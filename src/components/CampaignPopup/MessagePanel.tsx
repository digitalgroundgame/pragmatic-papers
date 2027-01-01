"use client"

import { sendGAEvent } from "@next/third-parties/google"
import React, { useEffect } from "react"

import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Button, buttonVariants } from "@/components/ui/button"
import type { CampaignMessage } from "@/data/campaigns"

import { PopupSheet } from "./PopupSheet"

const track = (campaign: string, outcome: "shown" | "dismissed" | "clicked"): void =>
  sendGAEvent("event", "campaign_popup", { campaign, outcome })

export interface MessagePanelProps {
  open: boolean
  message: CampaignMessage
  onClose: () => void
  /** The reader followed the button, which is what the message asked. */
  onDone: () => void
}

/** A message an editor wrote, with one button. */
export function MessagePanel({
  open,
  message: { heading, text, button },
  onClose,
  onDone,
}: MessagePanelProps): React.ReactNode {
  useEffect(() => {
    if (open) track(heading, "shown")
  }, [open, heading])

  const dismiss = (): void => {
    track(heading, "dismissed")
    onClose()
  }

  return (
    <PopupSheet open={open} onDismiss={dismiss} title={heading} description={text}>
      <div className="flex flex-wrap gap-2 md:justify-end">
        <PrefetchLink
          href={button.href}
          {...(button.newTab && { target: "_blank", rel: "noopener noreferrer" })}
          className={buttonVariants({ variant: "branded", size: "lg" })}
          onClick={() => {
            track(heading, "clicked")
            onDone()
          }}
        >
          {button.label}
        </PrefetchLink>
        <Button variant="outline" size="lg" onClick={dismiss}>
          No thanks
        </Button>
      </div>
    </PopupSheet>
  )
}
