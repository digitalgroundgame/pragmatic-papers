import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Logo } from "@/components/Logo"
import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { Copyright } from "@/Footer/Copyright"
import type { Footer } from "@/payload-types"
import { cn } from "@/utilities/utils"

import { DigitalGroundGamePanel } from "./DigitalGroundGamePanel"
import { JoinSignIn } from "./JoinSignIn"

/**
 * The Join screen, filling a page with no site header or footer: signing in, while readers can
 * make an account, beside a Digital Ground Game panel that runs to the screen's edges. The logo and the
 * copyright sit above and below the sign-in. Below `lg` the panel goes under them.
 */
export const Join: React.FC<{ accounts: boolean; copyright?: Footer["copyright"] }> = ({
  accounts,
  copyright,
}) => (
  <div data-fill-main className={cn("grid", accounts ? "lg:grid-cols-2" : "grid-rows-[auto_1fr]")}>
    <div className="flex flex-col items-center px-4 py-6">
      <PrefetchLink href="/" aria-label="Link to Home" className="inline-flex">
        <Logo />
      </PrefetchLink>
      {accounts ? (
        <section
          aria-labelledby="join-sign-in"
          className="flex w-full max-w-xs flex-1 flex-col justify-center gap-6 py-12"
        >
          <div className="space-y-2">
            <h1 id="join-sign-in">
              Sign in
              <BetaBadge feature="sso" />
            </h1>
            <p className="text-muted-foreground text-sm">
              Comment on articles with your own account. New here? Your first sign-in creates it.
            </p>
          </div>
          <JoinSignIn />
        </section>
      ) : null}
      <div className="flex items-center gap-2">
        <Copyright copyright={copyright} />
        <LazyModeToggle location="footer" />
      </div>
    </div>
    <DigitalGroundGamePanel heading={accounts ? "h2" : "h1"} />
  </div>
)
