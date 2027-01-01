"use client"

import { sendGAEvent } from "@next/third-parties/google"
import Link from "next/link"
import React, { useEffect, useRef, useState } from "react"

import { NewsletterSignupForm } from "@/blocks/NewsletterSignup/Component.client"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"

import { rememberDismissed, rememberSubscribed } from "./memory"

type Outcome = "shown" | "dismissed" | "subscribed" | "already_subscribed" | "sign_in"

const track = (outcome: Outcome): void => sendGAEvent("event", "newsletter_popup", { outcome })

export interface NewsletterPanelProps {
  open: boolean
  onClose: () => void
  turnstileSiteKey?: string
  /** Whether readers can make accounts here, so signing in is another way past the popup. */
  accounts: boolean
  siteName: string
}

/**
 * The newsletter popup: a modal panel over the bottom third of the page, taller when its content
 * needs it. Scrolling stops until the reader answers, and a tap on the page behind doesn't count
 * as one. Escape does, as in any dialog.
 */
export function NewsletterPanel({
  open,
  onClose,
  turnstileSiteKey,
  accounts,
  siteName,
}: NewsletterPanelProps): React.ReactNode {
  const [subscribed, setSubscribed] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const keepReading = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (open) track("shown")
  }, [open])

  // The form disables itself once it's sent, which would drop a keyboard reader's focus.
  useEffect(() => {
    if (subscribed) keepReading.current?.focus()
  }, [subscribed])

  const dismiss = (): void => {
    if (!subscribed) {
      rememberDismissed()
      track("dismissed")
    }
    onClose()
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && dismiss()} disablePointerDismissal>
      <SheetContent
        ref={popup}
        side="bottom"
        // Not the email field: the reader didn't ask for this, and a phone would open its keyboard.
        initialFocus={popup}
        className="data-[side=bottom]:border-t-brand max-h-[90dvh] min-h-1/3 justify-center overflow-y-auto outline-none data-[side=bottom]:border-t-4"
      >
        <div className="container grid max-w-5xl items-center gap-6 py-8 md:grid-cols-2 md:gap-12">
          <div className="space-y-2 pr-8 md:pr-0">
            <SheetTitle className="font-display text-4xl leading-none font-bold md:text-5xl">
              Get {siteName} daily
            </SheetTitle>
            <SheetDescription className="text-base text-balance">
              One article a day, straight to your inbox. Unsubscribe any time.
            </SheetDescription>
          </div>
          <div className="[&_[type=submit]]:bg-brand-fill space-y-4 [&_[type=submit]]:text-white [&_[type=submit]]:hover:brightness-90">
            <NewsletterSignupForm
              blockType="newsletterSignup"
              id="newsletter-popup-email"
              hideHeading
              turnstileSiteKey={turnstileSiteKey}
              onSubscribed={() => {
                setSubscribed(true)
                track("subscribed")
              }}
            />
            {subscribed ? (
              <Button ref={keepReading} variant="outline" onClick={dismiss}>
                Keep reading
              </Button>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={dismiss}>
                    No thanks
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      rememberSubscribed()
                      track("already_subscribed")
                      onClose()
                    }}
                  >
                    I already get it
                  </Button>
                </div>
                {accounts ? (
                  <p className="text-muted-foreground text-sm">
                    <Link
                      href="/join"
                      className="text-foreground underline underline-offset-4"
                      onClick={() => track("sign_in")}
                    >
                      Sign in
                    </Link>{" "}
                    and you won&apos;t see this again. An account also lets you comment.
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
