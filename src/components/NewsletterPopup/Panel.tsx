"use client"

import { sendGAEvent } from "@next/third-parties/google"
import Link from "next/link"
import React, { useEffect, useRef, useState } from "react"

import { NewsletterSignupForm } from "@/blocks/NewsletterSignup/Component.client"
import { PaperIcon } from "@/components/Logo/icons/PaperIcon"
import { PaperIconPattern } from "@/components/Logo/icons/PaperIconPattern"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/utilities/utils"

import { rememberDismissed, rememberSubscribed } from "./memory"

type Outcome = "shown" | "dismissed" | "subscribed" | "already_subscribed" | "sign_in"

const track = (outcome: Outcome): void => sendGAEvent("event", "newsletter_popup", { outcome })

/** The buttons that close the popup, on the brand fill. */
const ANSWER = "border-white text-white hover:bg-black/20 hover:text-white dark:hover:bg-black/20"

export interface NewsletterPanelProps {
  open: boolean
  onClose: () => void
  turnstileSiteKey?: string
  /** Whether readers can make accounts here, so signing in is another way past the popup. */
  accounts: boolean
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
        overlayClassName="bg-black/60 duration-500"
        className={cn(
          // Dark tokens in both themes: everything here sits on the brand fill.
          "dark bg-brand-fill max-h-[90dvh] min-h-1/3 justify-center overflow-x-hidden overflow-y-auto text-white outline-none",
          "duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] data-ending-style:duration-200 motion-reduce:transition-none",
          "data-ending-style:opacity-100 data-starting-style:opacity-100 data-[side=bottom]:border-t-0 data-[side=bottom]:data-ending-style:translate-y-full data-[side=bottom]:data-starting-style:translate-y-full",
          "[&_[data-slot=sheet-close]]:hover:bg-black/20 [&_a]:focus-visible:outline-2 [&_a]:focus-visible:outline-white [&_button]:focus-visible:border-white [&_button]:focus-visible:ring-white/70",
        )}
      >
        {/* Black, so the white text over it gains contrast rather than losing it. */}
        <PaperIconPattern
          id="newsletter-popup-pattern"
          className="pointer-events-none absolute inset-0 h-full w-full text-black opacity-10"
        />
        <div className="relative container grid items-center gap-6 py-10 md:grid-cols-[1.1fr_1fr] md:gap-12 md:py-14">
          <div className="flex items-center gap-6 pr-8 md:pr-0">
            <PaperIcon
              aria-hidden="true"
              className="motion-safe:animate-in motion-safe:zoom-in-0 motion-safe:spin-in-45 fill-mode-both hidden size-32 shrink-0 text-white delay-200 duration-500 lg:block"
            />
            <div className="motion-safe:animate-in motion-safe:slide-in-from-bottom-12 space-y-3 duration-700">
              <SheetTitle className="font-display text-5xl leading-[0.9] font-bold text-white md:text-6xl lg:text-7xl">
                Get Daily Pragmatic Papers
              </SheetTitle>
              <SheetDescription className="text-lg text-balance text-white">
                One article a day, straight to your inbox. Unsubscribe any time.
              </SheetDescription>
            </div>
          </div>
          <div className="space-y-4">
            <div
              className={cn(
                "[&_input]:h-12 [&_input]:border-white [&_input]:bg-white! [&_input]:text-base [&_input]:text-black [&_input]:placeholder:text-neutral-600 [&_input]:focus-visible:ring-black/50",
                "[&_[type=submit]]:h-12 [&_[type=submit]]:bg-black [&_[type=submit]]:px-6 [&_[type=submit]]:text-base [&_[type=submit]]:font-bold [&_[type=submit]]:text-white [&_[type=submit]]:hover:bg-black/80",
                "[&_[data-slot=field-description]]:text-white [&_[data-slot=field-error]]:font-bold [&_[data-slot=field-error]]:text-white",
              )}
            >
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
            </div>
            {subscribed ? (
              <Button ref={keepReading} variant="ghost" className={ANSWER} onClick={dismiss}>
                Keep reading
              </Button>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" className={ANSWER} onClick={dismiss}>
                    No thanks
                  </Button>
                  <Button
                    variant="ghost"
                    className={cn(ANSWER, "border-transparent")}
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
                  <p className="text-sm">
                    <Link
                      href="/join"
                      className="font-bold underline underline-offset-4"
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
