import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Logo } from "@/components/Logo"
import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { Copyright } from "@/Footer/Copyright"
import type { Footer, Page } from "@/payload-types"
import { docPath } from "@/utilities/routes"

import { DigitalGroundGamePanel } from "./DigitalGroundGamePanel"
import { EmailSignIn, JoinSignIn } from "./JoinSignIn"

/**
 * The Join screen, filling a page with no site header or footer: signing in, beside a Digital
 * Ground Game panel that runs to the screen's edges. The logo and the copyright sit above and
 * below the sign-in. Below `lg` the panel goes under them.
 */
export const Join: React.FC<{
  /** Whether readers can make an account. Staff can sign in with email either way. */
  accounts: boolean
  copyright?: Footer["copyright"]
  /** The published policies. */
  policies?: Pick<Page, "title" | "slug">[]
}> = ({ accounts, copyright, policies = [] }) => (
  <div data-fill-main className="grid lg:grid-cols-2">
    <div className="border-brand flex flex-col items-center border-t-8 px-4 py-6">
      <PrefetchLink href="/" aria-label="Link to Home" className="inline-flex">
        <Logo />
      </PrefetchLink>
      <section
        aria-labelledby="join-sign-in"
        className="flex w-full max-w-xs flex-1 flex-col justify-center gap-6 py-12 text-center"
      >
        <div className="space-y-2">
          <h1 id="join-sign-in">
            {/* The flask hangs beside the words, so they're centered without it. */}
            <span className="relative">
              Sign in
              {accounts ? (
                <BetaBadge feature="sso" className="absolute top-1/2 left-full -translate-y-1/2" />
              ) : null}
            </span>
          </h1>
          {accounts ? (
            <p className="text-muted-foreground text-sm text-balance">
              Comment on articles with your own account. New here? Your first sign-in creates it.
            </p>
          ) : null}
        </div>
        {accounts ? <JoinSignIn /> : <EmailSignIn />}
      </section>
      <div className="flex flex-col items-center gap-x-4 gap-y-2 sm:flex-row">
        <div className="flex items-center gap-2">
          <Copyright copyright={copyright} />
          <LazyModeToggle location="footer" />
        </div>
        {policies.length > 0 && (
          <div className="flex items-center gap-4">
            {policies.map(({ title, slug }) => (
              <PrefetchLink
                key={slug}
                href={docPath("pages", slug)}
                className="text-sm underline-offset-4 hover:underline"
              >
                {title}
              </PrefetchLink>
            ))}
          </div>
        )}
      </div>
    </div>
    <DigitalGroundGamePanel />
  </div>
)
