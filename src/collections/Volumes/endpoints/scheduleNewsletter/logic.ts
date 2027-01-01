import { render } from "@react-email/render"
import type { Payload } from "payload"

import { VolumeArticleEmail } from "@/emails/VolumeArticle"
import type { Article, Volume } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"
import { volumeShortLabel } from "../../volumeTitle"
import { isResolved } from "@/utilities/relationships"
import {
  createScheduledCampaign,
  listCampaignsByTags,
  listScheduledCampaigns,
  scheduleCampaign,
  updateScheduledCampaign,
  type TaggedCampaign,
} from "@/integrations/listmonk"
import {
  articleTag,
  buildEnv,
  campaignName,
  newsletterTag,
  nextWeekday7amET,
  parseArticleIdFromTag,
  volumeTag,
} from "./helpers"
import { siteNameOf } from "@/globals/SiteSettings/siteNameOf"

export interface ScheduleResult {
  created: number
  updated: number
  alreadySent: number
}

/**
 * How firmly a campaign claims its article, for one with several: sent (or part sent) first,
 * so it never goes out twice. Null for one cancelled before it sent anything.
 */
function claim({ status, started }: TaggedCampaign): number | null {
  if (status === "cancelled" && !started) return null
  if (status === "draft") return 1
  if (status === "scheduled") return 2
  return 3
}

/**
 * Schedules one Listmonk campaign per published article in a Volume.
 *
 * Behavior:
 *   - Re-runnable: an article already scheduled (matched by Listmonk tag
 *     "art-<id>") has its existing campaign's content (subject + body)
 *     refreshed in place, keeping its send_at — so editing an article and
 *     clicking again pushes the new content. New articles are created.
 *     A campaign that is sending, sent or paused is left untouched, and its
 *     article isn't scheduled again. One left as a draft, by a run that failed
 *     partway, is refreshed and scheduled.
 *   - Append-only: new articles always get send_at values after any existing
 *     scheduled campaigns on the list (queue-overlap policy).
 *   - 7am ET, weekdays only.
 *   - Each campaign is tagged [<marker>, "vol-<N>", "art-<articleId>"] — where
 *     the marker is "newsletter" in production and "newsletter-<env>" elsewhere —
 *     so admins can filter the dashboard but recipients never see them. The
 *     env-namespaced marker also keeps staging/dev runs from matching
 *     production's campaigns on a shared Listmonk server.
 *
 * Throws if Listmonk is unreachable, env config is missing, or the Volume
 * isn't found / has no published articles. The endpoint caller surfaces
 * the error to the editor's toast.
 *
 * @returns counts of newly scheduled and content-updated campaigns, and of articles
 *   left alone because theirs already went out
 */
export async function scheduleVolumeNewsletter(
  payload: Payload,
  volumeId: number,
): Promise<ScheduleResult> {
  const log = payload.logger
  log.info(`[newsletter] === scheduling campaigns for volume id=${volumeId} ===`)

  const volume = (await payload.findByID({
    collection: "volumes",
    id: volumeId,
    depth: 2,
    overrideAccess: true,
  })) as Volume

  const articles = (volume.articles ?? []).filter(
    (a): a is Article => isResolved(a) && a._status === "published",
  )

  if (articles.length === 0) {
    log.warn(`[newsletter] volume ${volumeId} has no published articles; nothing to schedule`)
    return { created: 0, updated: 0, alreadySent: 0 }
  }

  // Namespace tags/names by deploy environment so staging and dev runs sharing
  // production's Listmonk server never match or overwrite production's campaigns.
  const env = buildEnv()
  const marker = newsletterTag(env)

  const existingCampaigns = await listScheduledCampaigns()
  // Map this Volume's articles to the campaign already made for each via the
  // "art-<id>" tag. Tags are admin-only metadata — never sent to recipients.
  const thisVolumeTag = volumeTag(volume)
  const campaignByArticleId = new Map<number, TaggedCampaign>()
  for (const c of await listCampaignsByTags([marker, thisVolumeTag])) {
    const strength = claim(c)
    if (strength === null) continue
    for (const tag of c.tags) {
      const articleId = parseArticleIdFromTag(tag)
      if (articleId === null) continue
      const rival = campaignByArticleId.get(articleId)
      if (!rival || strength > (claim(rival) ?? 0)) campaignByArticleId.set(articleId, c)
    }
  }

  // Baseline = latest existing send across the entire list, or now if nothing
  // is queued. Honors the queue-overlap policy: a new Volume's day-1 lands
  // the weekday after whatever's currently scheduled.
  const now = new Date()
  const latestAny = existingCampaigns.reduce<Date | null>(
    (acc, c) => (!acc || c.sendAt > acc ? c.sendAt : acc),
    null,
  )
  const baseline = latestAny && latestAny > now ? latestAny : now
  log.info(
    `[newsletter] baseline = ${baseline.toISOString()} (existing campaigns on list: ${existingCampaigns.length}, this volume: ${campaignByArticleId.size})`,
  )

  const siteUrl = getSiteURL()
  const siteName = await siteNameOf({ payload })
  let cursor = baseline
  let created = 0
  let updated = 0
  let alreadySent = 0
  // Day index is the article's position in the published list, so re-running
  // produces stable "Day K of N" labels regardless of create order. Send times
  // stay append-only: existing campaigns keep their send_at and the cursor only
  // advances when something is newly scheduled.
  for (let i = 0; i < articles.length; i++) {
    const article = articles[i]!
    const name = campaignName(volumeShortLabel(volume), i, articles.length, article.title, env)
    const bodyHtml = await render(
      VolumeArticleEmail({
        article,
        volume: {
          title: volume.title,
          volumeNumber: volume.volumeNumber,
          slug: volume.slug ?? "",
        },
        dayIndex: i + 1,
        totalDays: articles.length,
        siteUrl,
        siteName,
      }),
    )
    const tags = [marker, thisVolumeTag, articleTag(article.id)]
    const existing = campaignByArticleId.get(article.id)

    if (existing) {
      const isDraft = existing.status === "draft"
      if (!isDraft && existing.status !== "scheduled") {
        log.info(
          `[newsletter]   article #${article.id} "${article.title}" campaign #${existing.id} is "${existing.status}" — leaving as-is`,
        )
        alreadySent++
        continue
      }
      // A draft's send time may have passed, so it queues like a new one.
      let sendAt = isDraft ? null : existing.sendAt
      if (!sendAt) {
        cursor = nextWeekday7amET(cursor)
        sendAt = cursor
      }
      await updateScheduledCampaign({
        campaignId: existing.id,
        name,
        subject: article.title,
        bodyHtml,
        sendAt: sendAt.toISOString(),
        // A PUT replaces tags wholesale, so copy the ones we fetched to avoid
        // dropping any an admin added in Listmonk. Best-effort: a tag edited
        // between the list fetch and this update would still be overwritten.
        // The identity tags (newsletter/vol-N/art-id) are always present here
        // since we matched the campaign on them.
        tags: existing.tags,
      })
      if (isDraft) {
        await scheduleCampaign(existing.id)
        log.info(
          `[newsletter]   day ${i + 1}: scheduled draft campaign #${existing.id} for article #${article.id} send_at=${sendAt.toISOString()}`,
        )
        created++
        continue
      }
      log.info(
        `[newsletter]   day ${i + 1}: updated campaign #${existing.id} content for article #${article.id}`,
      )
      updated++
      continue
    }

    cursor = nextWeekday7amET(cursor)
    const id = await createScheduledCampaign({
      name,
      subject: article.title,
      bodyHtml,
      sendAt: cursor.toISOString(),
      tags,
    })
    log.info(
      `[newsletter]   day ${i + 1}: created campaign #${id} for article #${article.id} send_at=${cursor.toISOString()}`,
    )
    created++
  }

  log.info(
    `[newsletter] === done — created ${created}, updated ${updated} campaigns for volume ${volumeId}, ${alreadySent} already sent ===`,
  )
  return { created, updated, alreadySent }
}
