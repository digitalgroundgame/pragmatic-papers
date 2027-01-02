"use client"

import { sendGAEvent } from "@next/third-parties/google"
import React, { useEffect, useId, useState } from "react"

import { NewsletterSignupForm } from "@/blocks/NewsletterSignup/Component.client"
import { rememberDone } from "@/components/CampaignPopup/memory"
import { type PickedCampaign, pickCampaign } from "@/components/CampaignPopup/pick"
import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import type { RunningCampaign } from "@/data/campaigns"
import { useInView } from "@/hooks/useInView"
import { cn } from "@/utilities/utils"

interface CampaignSlotProps {
  /** In the order editors put them: the reader sees the first that's for them. */
  campaigns: RunningCampaign[]
  siteName: string
  turnstileSiteKey?: string
}

interface CampaignBannerProps extends PickedCampaign, Omit<CampaignSlotProps, "campaigns"> {
  /** Holds the banner's space without showing it. */
  placeholder?: boolean
}

/** One campaign, in a page's layout. */
export function CampaignBanner({
  campaign: { id, message },
  card,
  siteName,
  turnstileSiteKey,
  placeholder = false,
}: CampaignBannerProps): React.ReactNode {
  const { ref, inView } = useInView<HTMLElement>({ threshold: 0.4 })
  const titleId = useId()
  const emailId = useId()
  const heading = message?.heading ?? `Get ${siteName} daily`
  const text = message ? message.text : "One article a day, straight to your inbox."
  const track = (outcome: "clicked" | "subscribed"): void =>
    sendGAEvent("event", "campaign_block", { campaign: heading, outcome })

  const ask = message ? (
    <PrefetchLink
      href={message.button.href}
      {...(message.button.newTab && { target: "_blank", rel: "noopener noreferrer" })}
      className={cn(buttonVariants({ variant: "branded", size: "lg" }), "w-fit")}
      onClick={() => {
        track("clicked")
        rememberDone(id)
      }}
    >
      {message.button.label}
    </PrefetchLink>
  ) : (
    <div className="[&_[type=submit]]:bg-brand-fill [&_[type=submit]]:text-white [&_[type=submit]]:hover:brightness-90">
      <NewsletterSignupForm
        blockType="newsletterSignup"
        id={emailId}
        hideHeading
        turnstileSiteKey={turnstileSiteKey}
        onSubscribed={() => track("subscribed")}
      />
    </div>
  )

  return (
    <>
      <section
        ref={ref}
        aria-labelledby={titleId}
        className={cn(
          "container mb-9 grid items-center gap-6 md:mb-12 md:gap-10",
          placeholder && "invisible",
          message && !card ? "md:grid-cols-[1fr_auto]" : "md:grid-cols-2",
        )}
      >
        <div className="space-y-2">
          <h2
            id={titleId}
            className="font-display text-3xl leading-none font-bold text-balance md:text-4xl"
          >
            {heading}
          </h2>
          {text ? <p className="text-muted-foreground text-balance">{text}</p> : null}
          {card ? <div className="pt-4">{ask}</div> : null}
        </div>
        {card ? <card.Preview card={card.own} in="page" seen={inView} /> : ask}
      </section>
      <div className={cn("container mb-9 last:hidden md:mb-12", placeholder && "invisible")}>
        <Separator />
      </div>
    </>
  )
}

/** Holds the space for what most readers will see, and shows it once the browser knows who's here. */
export function CampaignSlot({ campaigns, ...site }: CampaignSlotProps): React.ReactNode {
  const [picked, setPicked] = useState<PickedCampaign | null>()

  useEffect(() => {
    let left = false
    void pickCampaign(campaigns).then((next) => {
      if (!left) setPicked(next)
    })
    return () => {
      left = true
    }
  }, [campaigns])

  if (picked) return <CampaignBanner key={picked.campaign.id} {...picked} {...site} />
  const likely = campaigns.find(({ audience }) => audience !== "signedIn")
  if (picked === null || !likely) return null
  return <CampaignBanner campaign={likely} {...site} placeholder />
}
