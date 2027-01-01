import { getCampaigns, type RunningCampaign } from "@/data/campaigns"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"

/** What editors are running that this site can show, or null while Campaigns is off. */
export async function campaignsForReaders(): Promise<RunningCampaign[] | null> {
  if (!(await isExperimentEnabled("campaigns"))) return null
  const [campaigns, designer] = await Promise.all([
    getCampaigns(),
    isExperimentEnabled("cardDesigner"),
  ])
  return designer ? campaigns : campaigns.filter(({ shows }) => shows !== "card")
}
