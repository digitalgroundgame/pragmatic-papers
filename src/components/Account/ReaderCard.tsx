"use client"

import React from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { badgeLook } from "@/components/Comments/AuthorBadges"
import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { isCardBackground } from "@/collections/Users/cardBackground"
import type { HeldAchievement, MyAchievements, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"
import { formatLongDate } from "@/utilities/formatDate"
import { getInitials } from "@/utilities/getInitials"
import { cn } from "@/utilities/utils"

import { CARD_BACKGROUND_LOOKS } from "./cardBackgrounds"
import { CardMark, CardPaper } from "./CardPaper"

const monthAndYear = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })

const Stats: React.FC<{ reading: MyReading | undefined; className?: string }> = ({
  reading,
  className,
}) => {
  const stats: [count: number | undefined, one: string, many: string][] = [
    [reading?.articlesRead, "article read", "articles read"],
    ...(reading?.volumesRead === null
      ? []
      : [
          [reading?.volumesRead, "volume read", "volumes read"] as [
            number | undefined,
            string,
            string,
          ],
        ]),
    [reading?.daysVisited, "day visited", "days visited"],
  ]
  return (
    <dl className="grid grid-cols-3 gap-4">
      {stats.map(([count, one, many]) => (
        <div key={many} className="flex flex-col-reverse justify-end gap-1">
          <dt className="text-muted-foreground text-sm">{count === 1 ? one : many}</dt>
          <dd
            className={cn(
              "font-display text-5xl leading-none font-bold tracking-wide md:text-6xl",
              className,
            )}
          >
            {count === undefined ? (
              <Skeleton className="h-[1em] w-12" />
            ) : (
              count.toLocaleString("en-US")
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

const Achievement: React.FC<{ achievement: HeldAchievement }> = ({
  achievement: { label, description, starter, earnedAt },
}) => {
  const { icon: Icon, className } = badgeLook({ key: starter, label })
  return (
    <li className="flex gap-3 text-sm">
      <span className="bg-background flex size-10 shrink-0 items-center justify-center rounded-full border">
        <Icon aria-hidden="true" className={cn("size-5", className)} />
      </span>
      <div>
        <p className="font-semibold">{label}</p>
        <p className="text-muted-foreground">
          {description}
          {earnedAt ? ` Earned ${formatLongDate(earnedAt)}.` : null}
        </p>
      </div>
    </li>
  )
}

export interface ReaderCardProps {
  account: AccountSummary
  /** Undefined while they load; null while they're switched off, which leaves them off the card. */
  reading: MyReading | null | undefined
  achievements: MyAchievements | null | undefined
  /** Opens the sign-ins in Settings, for a reader with no email address yet. */
  onVerifyEmail: () => void
}

/** The signed-in reader's card: who they are, what they've read and what they've earned. */
export const ReaderCard: React.FC<ReaderCardProps> = ({
  account,
  reading,
  achievements,
  onVerifyEmail,
}) => {
  const { name, image, joinedAt, role, email, settings } = account
  const background = isCardBackground(settings.cardBackground) ? settings.cardBackground : "plain"
  const { special } = CARD_BACKGROUND_LOOKS[background]
  const held = achievements?.achievements
  return (
    <section
      aria-label="Your card"
      className={cn(
        "border-t-brand bg-card text-card-foreground relative isolate overflow-hidden rounded-sm border border-t-8 shadow-lg",
        special?.theme,
      )}
      style={special?.colors}
    >
      <CardPaper background={background} rendered />
      <div className="relative space-y-8 p-6 md:p-8">
        <div className="flex items-center justify-between gap-4">
          <LogomarkIcon className="h-4 w-auto sm:h-5" />
          <p className="flex items-center font-serif text-xs font-bold tracking-widest whitespace-nowrap uppercase">
            {role ?? "Reader"}
            <BetaBadge feature="sso" />
          </p>
        </div>
        <div className={cn("flex items-center gap-4", special?.room)}>
          <Avatar aria-hidden="true" className="size-20 md:size-24">
            {image ? <AvatarImage src={image} alt="" referrerPolicy="no-referrer" /> : null}
            <AvatarFallback className="font-display text-3xl font-bold md:text-4xl">
              {getInitials(name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 space-y-2">
            <p className="font-display text-4xl leading-none font-bold tracking-wide wrap-anywhere md:text-6xl">
              {name}
            </p>
            {joinedAt ? (
              <p className="text-muted-foreground text-sm">Since {monthAndYear(joinedAt)}</p>
            ) : null}
          </div>
        </div>
        {/* On a phone it sits over the line above the achievements, clear of the name. */}
        <CardMark
          background={background}
          rendered
          className="right-6 -bottom-8 z-10 mb-0! h-14 w-auto sm:top-20 sm:right-8 sm:bottom-auto sm:h-28"
        />
        {reading === null ? null : <Stats reading={reading} className={special?.totals} />}
      </div>
      {held || (achievements === null && !email) ? (
        <div
          className={cn(
            "relative space-y-4 border-t border-dashed p-6 md:px-8",
            special ? null : "bg-muted/60",
          )}
        >
          {held ? (
            <h2 className="font-sans text-sm font-semibold tracking-normal md:text-sm">
              Achievements
              <BetaBadge feature="achievements" />
            </h2>
          ) : null}
          {held?.length ? (
            <ul className="grid gap-6 sm:grid-cols-2">
              {held.map((achievement) => (
                <Achievement key={achievement.key} achievement={achievement} />
              ))}
            </ul>
          ) : null}
          {email && held?.length === 0 ? (
            <p className="text-muted-foreground text-sm">The ones you earn go here.</p>
          ) : null}
          {email ? null : (
            <p className="text-muted-foreground text-sm">
              Verify your email{held ? ` to earn ${held.length ? "another" : "your first"}` : null}:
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
      ) : null}
    </section>
  )
}
