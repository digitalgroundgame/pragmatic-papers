import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { MyAchievements, MyReading } from "@/plugins/achievements"
import type { AccountSummary as Account } from "@/plugins/sso/endpoints/account"

import { CARD_STATS, type CardStatName, isCounted } from "./cardStats"

/** What the card says about a reader, in plain text, for a site with cards switched off. */
export const AccountSummary: React.FC<{
  account: Account
  /** Undefined while they load; null while they're switched off. */
  reading: MyReading | null | undefined
  achievements: MyAchievements | null | undefined
  /** Opens the sign-ins in Settings, for a reader with no email address yet. */
  onVerifyEmail: () => void
}> = ({ account: { name, email }, reading, achievements, onVerifyEmail }) => {
  const held = achievements?.achievements
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1>
          Your account
          <BetaBadge feature="sso" />
        </h1>
        <p className="text-sm">
          Signed in as <span className="font-semibold">{name}</span>
          {email ? <span className="text-muted-foreground"> ({email})</span> : null}.
        </p>
        {email ? null : (
          <p className="text-muted-foreground text-sm">
            Verify your email
            {held ? ` to earn ${held.length ? "another" : "your first"} achievement` : null}:
            connect Google or Discord in{" "}
            <Button
              variant="link"
              className="text-foreground h-auto p-0 underline"
              onClick={onVerifyEmail}
            >
              Settings
            </Button>
            .
          </p>
        )}
      </div>
      {reading ? (
        <dl className="grid w-fit grid-cols-[auto_auto] gap-x-6 gap-y-1 text-sm">
          {(Object.keys(CARD_STATS) as CardStatName[])
            .filter((stat) => isCounted(stat, reading))
            .map((stat) => (
              <React.Fragment key={stat}>
                <dt className="text-muted-foreground">{CARD_STATS[stat].label}</dt>
                <dd>{CARD_STATS[stat].count(reading)?.toLocaleString("en-US")}</dd>
              </React.Fragment>
            ))}
        </dl>
      ) : null}
      {held ? (
        <section className="space-y-3" aria-labelledby="achievements-heading">
          <h2 id="achievements-heading" className="text-lg font-semibold">
            Achievements
            <BetaBadge feature="achievements" />
          </h2>
          {held.length ? (
            <ul className="space-y-3">
              {held.map(({ key, label, description }) => (
                <li key={key} className="space-y-1">
                  <Badge variant="secondary">{label}</Badge>
                  <p className="text-sm">{description}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground text-sm">You haven&apos;t earned any yet.</p>
          )}
        </section>
      ) : null}
    </div>
  )
}
