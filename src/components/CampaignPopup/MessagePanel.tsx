"use client"

import { sendGAEvent } from "@next/third-parties/google"
import React, { useEffect } from "react"

import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Button, buttonVariants } from "@/components/ui/button"
import type { CampaignMessage } from "@/data/campaigns"
import { cn } from "@/utilities/utils"

import { CardPreview } from "./CardPreview"
import type { OwnCard } from "./ownCard"
import { PopupSheet } from "./PopupSheet"

const track = (campaign: string, outcome: "shown" | "dismissed" | "clicked"): void =>
  sendGAEvent("event", "campaign_popup", { campaign, outcome })

export interface MessagePanelProps {
  open: boolean
  message: CampaignMessage
  /** Shown beside the message. */
  card?: OwnCard
  onClose: () => void
  /** The reader followed the button, which is what the message asked. */
  onDone: () => void
}

/** A message an editor wrote, with one button, and the reader's card if it's about that. */
export function MessagePanel({
  open,
  message: { heading, text, button },
  card,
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

  const buttons = (
    <div className={cn("flex flex-wrap gap-2", !card && "md:justify-end")}>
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
  )

  return (
    <PopupSheet
      open={open}
      onDismiss={dismiss}
      title={heading}
      description={text}
      actions={card && buttons}
    >
      {card ? <CardPreview card={card} /> : buttons}
    </PopupSheet>
  )
}
