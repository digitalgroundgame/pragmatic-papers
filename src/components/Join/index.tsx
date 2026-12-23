import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { LinkButton } from "@/components/ui/link-button"
import { cn } from "@/utilities/utils"

import { DISCORD_INVITE_URL } from "./discord"
import { JoinSignIn } from "./JoinSignIn"

/** The ways to join: an account on the site, while readers can make one, and the Discord. */
export const Join: React.FC<{ accounts: boolean }> = ({ accounts }) => (
  <div className={cn("grid max-w-4xl gap-6", accounts && "md:grid-cols-2")}>
    {accounts ? (
      <Card role="region" aria-labelledby="join-account">
        <CardHeader>
          <CardTitle>
            <h2 id="join-account" className="text-xl font-semibold">
              Log in
              <BetaBadge feature="sso" />
            </h2>
          </CardTitle>
          <CardDescription>
            Comment on articles under your own name. Your first sign-in makes your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <JoinSignIn />
        </CardContent>
      </Card>
    ) : null}
    <Card role="region" aria-labelledby="join-discord">
      <CardHeader>
        <CardTitle>
          <h2 id="join-discord" className="text-xl font-semibold">
            Join the Discord
          </h2>
        </CardTitle>
        <CardDescription>
          Talk with other readers and the people who write the papers, on the Digital Ground Game
          server.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LinkButton href={DISCORD_INVITE_URL} target="_blank" rel="noopener noreferrer">
          Open Discord
        </LinkButton>
      </CardContent>
    </Card>
  </div>
)
