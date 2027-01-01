import { type Volume } from "@/payload-types"
import { type CollectionAfterChangeHook, type PayloadRequest } from "payload"
import { Volumes } from ".."

import { getSiteURL } from "@/utilities/getURL"

import { alreadyPushed } from "./alreadyPushed"
import { siteNameOf } from "@/globals/SiteSettings/siteNameOf"

/**
 * Whether a volume being published was published before. Its versions say so rather than its
 * `publishedAt`, which an editor can set in a draft. This publish has already saved its own.
 */
async function publishedBefore(id: number, req: PayloadRequest): Promise<boolean> {
  const { totalDocs } = await req.payload.countVersions({
    collection: "volumes",
    overrideAccess: true,
    req,
    where: { and: [{ parent: { equals: id } }, { "version._status": { equals: "published" } }] },
  })
  return totalDocs > 1
}

export const pushToWebhooks: CollectionAfterChangeHook<Volume> = async (args) => {
  if (args.previousDoc._status !== "draft" || args.doc._status !== "published") return
  if (await publishedBefore(args.doc.id, args.req)) return

  // The saved doc, not the request's `data`: a publish that sends only `_status` has no slug.
  const url = `${getSiteURL()}/${Volumes.slug}/${args.doc.slug}`
  const { payload } = args.req
  const siteName = await siteNameOf({ payload, req: args.req })
  const webhooks = await payload.find({ collection: "webhooks", pagination: false })

  for (const webhook of webhooks.docs) {
    if (alreadyPushed(webhook.pushed, args.doc)) continue

    const res = await fetch(webhook.url, {
      method: "post",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        content: url,
        username: siteName,
        avatar_url: `${getSiteURL()}/android-chrome-192x192.png`,
      }),
    }).catch((e) => {
      console.error(e)
    })

    if (!res || !res.ok) {
      console.error(`Request to webhook ${webhook.name} failed`)
      if (res) console.error(`    ${res.status}: ${res.statusText}`)
      // One webhook failing is no reason to keep the volume from the others.
      continue
    }

    const volumesPushed = webhook.pushed ?? []
    // No `id`: array row IDs are primary keys shared by every webhook's rows, so reusing the
    // volume's ID made the second webhook's record collide with the first's.
    volumesPushed.push({
      volumeNumber: args.doc.volumeNumber,
      timePushed: new Date(Date.now()).toISOString(),
    })

    // Awaited, so the record exists once the publish returns, and caught, in a transaction of its
    // own, so failing to record a push that already went out never fails the publish itself.
    try {
      await payload.update({
        collection: "webhooks",
        id: webhook.id,
        data: {
          pushed: volumesPushed,
        },
      })
    } catch (error) {
      payload.logger.error({ err: error }, `Couldn't record the push to webhook ${webhook.name}`)
    }
  }
}
