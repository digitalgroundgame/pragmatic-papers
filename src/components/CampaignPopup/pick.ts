import { isSubscribed } from "@/components/NewsletterPopup/memory"
import type { RunningCampaign } from "@/data/campaigns"

import { isDone, rememberMet } from "./memory"
import type { OwnCard } from "./ownCard"
import { isFor } from "./timing"

export interface PickedCampaign {
  campaign: RunningCampaign
  /** For a campaign that shows the reader's card. */
  card?: OwnCard
}

const loadCard = (): Promise<OwnCard | "designed" | null> =>
  import("./ownCard").then(
    ({ getOwnCard }) => getOwnCard(),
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
