import { isSubscribed } from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"

import { isDone, rememberMet } from "./memory"
import type { CardPreview } from "./CardPreview"
import type { OwnCard } from "./ownCard"
import { isFor } from "./timing"

export interface PickedCampaign {
  campaign: RunningCampaign
  /** For a campaign that shows the reader's card: what's on it, and what draws it. */
  card?: { own: OwnCard; Preview: typeof CardPreview }
}

// Loaded together, before anything renders: a chunk that failed while rendering would take the
// whole page down.
const loadCard = (): Promise<PickedCampaign["card"] | "designed" | null> =>
  Promise.all([import("./ownCard").then((m) => m.getOwnCard()), import("./CardPreview")]).then(
    ([own, { CardPreview: Preview }]) => (own && own !== "designed" ? { own, Preview } : own),
    () => null,
  )

/** The first of `campaigns` that's for this reader and still has something to ask them. */
export async function pickCampaign(campaigns: RunningCampaign[]): Promise<PickedCampaign | null> {
  for (const campaign of campaigns) {
    const { id, shows, audience } = campaign
    if (!isFor(audience) || isDone(id)) continue
    if (shows === "newsletter" && isSubscribed()) continue
    if (shows !== "card") return { campaign }
    const card = await loadCard()
    if (card === "designed") rememberMet(id)
    else if (card) return { campaign, card }
  }
  return null
}
