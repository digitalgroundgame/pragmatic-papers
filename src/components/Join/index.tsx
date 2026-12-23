import React from "react"

import { BetaBadge } from "@/components/BetaBadge"

import { DiscordSplash } from "./DiscordSplash"
import { JoinSignIn } from "./JoinSignIn"

/**
 * The Join screen, filling the page between the `thin` header and footer: logging in, while
 * readers can make an account, beside the Discord. Below `lg` the Discord goes under it.
 */
export const Join: React.FC<{ accounts: boolean }> = ({ accounts }) =>
  accounts ? (
    <div data-fill-main className="container grid gap-4 py-4 lg:grid-cols-2">
      <section aria-labelledby="join-log-in" className="grid place-items-center py-12">
        <div className="w-full max-w-xs space-y-6">
          <div className="space-y-2">
            <h1 id="join-log-in">
              Join us
              <BetaBadge feature="sso" />
            </h1>
            <p className="text-muted-foreground text-sm">
              Log in to comment on articles. Your first sign-in makes your account.
            </p>
          </div>
          <JoinSignIn />
        </div>
      </section>
      <DiscordSplash heading="h2" />
    </div>
  ) : (
    <div data-fill-main className="container grid py-4">
      <DiscordSplash heading="h1" />
    </div>
  )
