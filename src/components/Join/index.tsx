import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { LinkButton } from "@/components/ui/link-button"

import { DISCORD_INVITE_URL } from "./discord"
import { JoinSignIn } from "./JoinSignIn"

/**
 * The Join screen: a narrow column in the middle of the page, between the `thin` header and
 * footer. It offers an account on the site, while readers can make one, and the Discord.
 */
export const Join: React.FC<{ accounts: boolean }> = ({ accounts }) => (
  <div data-fill-main className="grid place-items-center px-4 py-12">
    <div className="w-full max-w-xs space-y-6">
      <div className="space-y-2">
        <h1>
          Join us
          {accounts ? <BetaBadge feature="sso" /> : null}
        </h1>
        <p className="text-muted-foreground text-sm">
          {accounts
            ? "Log in to comment on articles. Your first sign-in makes your account."
            : "Talk with other readers and the people who write the papers."}
        </p>
      </div>
      {accounts ? (
        <>
          <JoinSignIn />
          <div className="text-muted-foreground flex items-center gap-3 text-sm">
            <span aria-hidden="true" className="bg-border h-px flex-1" />
            or
            <span aria-hidden="true" className="bg-border h-px flex-1" />
          </div>
        </>
      ) : null}
      <LinkButton
        variant="outline"
        size="lg"
        className="h-10 w-full"
        href={DISCORD_INVITE_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Join our Discord
      </LinkButton>
    </div>
  </div>
)
