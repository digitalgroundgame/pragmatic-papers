import { unstable_cache } from "next/cache"

import {
  CAMPAIGNS_TAG,
  type CampaignAudience,
  type CampaignSection,
  type CampaignShows,
} from "@/collections/Campaigns/options"
import { getPayloadClient } from "@/data/payload"
import type { Campaign } from "@/payload-types"
import { linkHref, linksToUnpublished } from "@/utilities/linkField"

export interface CampaignMessage {
  heading: string
  text?: string
  button: { label: string; href: string; newTab: boolean }
}

/** A running campaign as the browser gets it, on every page: nothing in it is private. */
export interface RunningCampaign {
  id: number
  shows: CampaignShows
  audience: CampaignAudience
  /** Where its popup opens. None for one that only Campaign blocks show. */
  sections: CampaignSection[]
  delaySeconds: number
  cooldownDays: number
  message?: CampaignMessage
}

function toMessage(message: Campaign["message"]): CampaignMessage | undefined {
  if (!message?.heading) return undefined
  const { button } = message
  const href = linksToUnpublished(button) ? null : linkHref(button)
  if (!button?.label || !href) return undefined
  return {
    heading: message.heading,
    ...(message.text && { text: message.text }),
    button: { label: button.label, href, newTab: Boolean(button.newTab) },
  }
}

/** Null for a message whose button has nowhere to go, such as a page that's been unpublished. */
export function toRunningCampaign(campaign: Campaign): RunningCampaign | null {
  const message = campaign.shows === "newsletter" ? undefined : toMessage(campaign.message)
  if (campaign.shows !== "newsletter" && !message) return null
  return {
    id: campaign.id,
    shows: campaign.shows,
    audience: campaign.shows === "card" ? "signedIn" : (campaign.audience ?? "everyone"),
    sections: campaign.popup?.sections ?? [],
    delaySeconds: campaign.popup.delay,
    cooldownDays: campaign.popup.cooldown,
    ...(message && { message }),
  }
}

async function readCampaigns(): Promise<RunningCampaign[]> {
  const payload = await getPayloadClient()
  const every = { collection: "campaigns", pagination: false, overrideAccess: true } as const
  const [published, list] = await Promise.all([
    payload.find({ ...every, where: { _status: { equals: "published" } }, depth: 1 }),
    // As the admin lists them: dragging one with unpublished changes moves only its draft.
    payload.find({ ...every, draft: true, sort: "_order", depth: 0, select: { name: true } }),
  ])
  const place = new Map(list.docs.map(({ id }, index) => [id, index]))
  const docs = [...published.docs].sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0))
  return docs.flatMap((campaign) => toRunningCampaign(campaign) ?? [])
}

/**
 * The published campaigns, in the order editors put them, cached until one changes
 * (`revalidateCampaigns`). Development reads them each time, as `getGlobal` does.
 */
export const getCampaigns = (): Promise<RunningCampaign[]> =>
  process.env.NODE_ENV === "development"
    ? readCampaigns()
    : unstable_cache(readCampaigns, [CAMPAIGNS_TAG], { tags: [CAMPAIGNS_TAG] })()
