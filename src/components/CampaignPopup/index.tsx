import React from "react"

import {
  ALL_SECTIONS,
  DEFAULT_COOLDOWN_DAYS,
  DEFAULT_DELAY_SECONDS,
} from "@/collections/Campaigns/options"
import { getCampaigns, type RunningCampaign } from "@/data/campaigns"
import { getSiteName } from "@/data/siteName"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import { getTurnstileSiteKey } from "@/integrations/cloudflare/turnstile"

import { CampaignPopupTrigger } from "./Trigger"

/** What the `newsletterPopup` experiment runs on a site where Campaigns is off. */
const NEWSLETTER_POPUP: RunningCampaign = {
  // No campaign of the site's own has this id.
  id: 0,
  shows: "newsletter",
  audience: "signedOut",
  sections: ALL_SECTIONS,
  delaySeconds: DEFAULT_DELAY_SECONDS,
  cooldownDays: DEFAULT_COOLDOWN_DAYS,
}

async function runningCampaigns(): Promise<RunningCampaign[]> {
  if (await isExperimentEnabled("campaigns")) {
    const [campaigns, designer] = await Promise.all([
      getCampaigns(),
      isExperimentEnabled("cardDesigner"),
    ])
    return designer ? campaigns : campaigns.filter(({ shows }) => shows !== "card")
  }
  return (await isExperimentEnabled("newsletterPopup")) ? [NEWSLETTER_POPUP] : []
}

/**
 * Asks readers for one thing at a time, as the campaigns editors run say. Pages are one cached copy
 * for everyone, so the browser decides whether, when and which to ask.
 */
export async function CampaignPopup(): Promise<React.ReactNode> {
  const campaigns = await runningCampaigns()
  if (!campaigns.length) return null
  // Sign-ups open with comments (`ssoOptions.signUp`).
  const [sso, comments, siteName] = await Promise.all([
    isPluginEnabled("sso"),
    isPluginEnabled("comments"),
    getSiteName(),
  ])
  return (
    <CampaignPopupTrigger
      campaigns={campaigns}
      newsletter={{
        turnstileSiteKey: getTurnstileSiteKey(),
        accounts: sso && comments,
        siteName,
      }}
    />
  )
}
