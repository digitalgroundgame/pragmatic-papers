"use client"

import React from "react"

import { NewsletterPanel, type NewsletterPanelProps } from "@/components/NewsletterPopup/Panel"
import type { RunningCampaign } from "@/data/campaigns"

import { MessagePanel } from "./MessagePanel"

export interface CampaignPanelProps {
  campaign: RunningCampaign
  /** What the newsletter's panel needs to know about the site. */
  newsletter: Omit<NewsletterPanelProps, "open" | "onClose">
  open: boolean
  onClose: () => void
  /** The reader did what the campaign asked. */
  onDone: () => void
}

/** The panel for what a campaign shows. */
export function CampaignPanel({
  campaign: { shows, audience, message },
  newsletter,
  open,
  onClose,
  onDone,
}: CampaignPanelProps): React.ReactNode {
  if (shows === "message") {
    return message ? (
      <MessagePanel message={message} open={open} onClose={onClose} onDone={onDone} />
    ) : null
  }
  return (
    <NewsletterPanel
      {...newsletter}
      // It offers signing in as a way to stop being asked, which only holds for this audience.
      accounts={newsletter.accounts && audience === "signedOut"}
      open={open}
      onClose={onClose}
    />
  )
}
