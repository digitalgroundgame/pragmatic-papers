"use client"

import { usePathname } from "next/navigation"
import React, { useEffect, useRef, useState } from "react"

import type { RunningCampaign } from "@/data/campaigns"

import type { CampaignPanel, CampaignPanelProps } from "./CampaignPanel"
import { rememberClosed, rememberDone } from "./memory"
import { isFromSearch, sectionOf, whenReading } from "./timing"

// The dialog's code loads when it's about to show, so it isn't in every page's JavaScript.
const load = (): Promise<typeof CampaignPanel | null> =>
  import("./CampaignPanel").then(
    (m) => m.CampaignPanel,
    () => null,
  )

interface Shown {
  Panel: typeof CampaignPanel
  campaign: RunningCampaign
  /** The page it opened over. Leaving that page closes it, unanswered. */
  pathname: string
  open: boolean
}

interface CampaignPopupTriggerProps extends Pick<CampaignPanelProps, "newsletter"> {
  /** In the order they're asked: the first one meant for this reader is the one they see. */
  campaigns: RunningCampaign[]
}

/** Waits for the moment to ask, then opens a campaign's panel over the page the reader is on. */
export function CampaignPopupTrigger({
  campaigns,
  newsletter,
}: CampaignPopupTriggerProps): React.ReactNode {
  const pathname = usePathname()
  // The page the visit began on, until the reader leaves it.
  const landing = useRef<string | null>(pathname)
  const [shown, setShown] = useState<Shown | null>(null)

  useEffect(() => {
    if (landing.current !== pathname) landing.current = null
    if (landing.current !== null && isFromSearch(document.referrer)) return
    const section = sectionOf(pathname)
    const here = campaigns.filter(({ sections }) => section && sections.includes(section))
    if (!here.length) return

    let cancelled = false
    const stop = whenReading(here, (campaign) => {
      void load().then((Panel) => {
        if (!cancelled && Panel) setShown({ Panel, campaign, pathname, open: true })
      })
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [pathname, campaigns])

  if (!shown) return null
  const { Panel, campaign } = shown
  const close = (remember: (id: number) => void) => (): void => {
    remember(campaign.id)
    setShown({ ...shown, open: false })
  }
  return (
    <Panel
      campaign={campaign}
      newsletter={newsletter}
      open={shown.open && shown.pathname === pathname}
      onClose={close(rememberClosed)}
      onDone={close(rememberDone)}
    />
  )
}
