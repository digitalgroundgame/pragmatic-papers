import React from "react"

import { campaignsForReaders } from "@/components/CampaignPopup/running"
import { getSiteName } from "@/data/siteName"
import { getTurnstileSiteKey } from "@/integrations/cloudflare/turnstile"

import { CampaignSlot } from "./Component.client"

/** The campaigns running now. Pages are one cached copy, so the browser picks the reader's. */
export async function CampaignBlock(): Promise<React.ReactNode> {
  const campaigns = await campaignsForReaders()
  if (!campaigns?.length) return null
  return (
    <CampaignSlot
      campaigns={campaigns}
      siteName={await getSiteName()}
      turnstileSiteKey={getTurnstileSiteKey()}
    />
  )
}
