"use client"

import React from "react"

import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Tile, TileList } from "@/components/Tile"
import { Skeleton } from "@/components/ui/skeleton"
import type { MyAchievements, MyReading, NextGoal } from "@/plugins/achievements"
import type { GroupProgress } from "@/plugins/achievements/reading/types"
import type { MyLikes } from "@/plugins/likes"
import type { DocSummary } from "@/utilities/publishedDocs"

import { Achievements } from "./Achievements"
import type { CardPieces } from "./cardPieces"
import { NextUp } from "./NextUp"
import { ProgressBars } from "./ProgressBars"
import { volumeName } from "./volumeName"

/** "today", "yesterday" or "December 20", in the reader's own time zone. */
function dayOf(timestamp: string): string {
  const date = new Date(timestamp)
  const now = new Date()
  const midnight = (day: Date) => new Date(day.getFullYear(), day.getMonth(), day.getDate())
  const days = Math.round((midnight(now).getTime() - midnight(date).getTime()) / 86_400_000)
  if (days <= 0) return "today"
  if (days === 1) return "yesterday"
  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  })
}

/** The title without a "Volume 3:" of its own, which the line above it says. */
const shortTitle = ({ title, number }: GroupProgress) =>
  (number !== null && title.replace(new RegExp(`^volume ${number}\\b[:\\s–-]*`, "i"), "")) || title

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-6">
    <h2 className="md:text-3xl">{title}</h2>
    {children}
  </section>
)

const Volume: React.FC<{ volume: GroupProgress }> = ({ volume }) => {
  const { href, number, articles, read, next } = volume
  return (
    <li className="space-y-2">
      <div className="flex items-end justify-between gap-4">
        <div>
          {number === null ? null : (
            <p className="text-muted-foreground text-sm">{volumeName(volume)}</p>
          )}
          <PrefetchLink
            href={href}
            className="font-serif text-lg font-bold underline-offset-4 hover:underline"
          >
            {shortTitle(volume)}
          </PrefetchLink>
        </div>
        <p className="text-muted-foreground shrink-0 text-sm">
          {read} of {articles} read
        </p>
      </div>
      <ProgressBars done={read} total={articles} />
      {next ? (
        <p className="text-sm">
          Next:{" "}
          <PrefetchLink
            href={next.href}
            className="font-serif text-base font-bold underline underline-offset-4"
          >
            {next.title}
          </PrefetchLink>
        </p>
      ) : null}
    </li>
  )
}

const Articles: React.FC<{ articles: (DocSummary & { meta: string })[] }> = ({ articles }) => (
  <TileList>
    {articles.map(({ title, href, image, meta }) => (
      <Tile key={href} href={href} title={title} image={image} meta={meta} wrapTitle />
    ))}
  </TileList>
)

/** What the reader can earn next, and what they have under way, read and liked. */
export const ReadingTab: React.FC<{
  /** Undefined while they load, null while their feature is switched off. */
  reading: MyReading | null | undefined
  goals: NextGoal[] | null | undefined
  likes: MyLikes | null | undefined
  achievements: MyAchievements | null | undefined
  /** Whether a card above shows what they've earned. */
  cards: boolean
  /** The published pieces, for the pins. */
  pieces?: CardPieces
}> = ({ reading, goals, likes, achievements, cards, pieces }) => {
  if (reading === undefined || goals === undefined || (!cards && achievements === undefined)) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading your reading">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    )
  }

  const { volumes, recent = [] } = reading ?? {}
  const liked = likes?.articles ?? []
  // A volume in Next up isn't said twice.
  const underWay = (volumes ?? []).filter(
    ({ href }) => !goals?.some(({ volume }) => volume?.href === href),
  )
  return (
    <div className="space-y-12">
      {cards ? (
        <NextUp goals={goals ?? []} pieces={pieces} />
      ) : achievements ? (
        <Achievements held={achievements.achievements} goals={goals ?? []} />
      ) : null}
      {underWay.length ? (
        <Section title="Keep reading">
          <ul className="space-y-6">
            {underWay.map((volume) => (
              <Volume key={volume.href} volume={volume} />
            ))}
          </ul>
        </Section>
      ) : null}
      {recent.length ? (
        <Section title="History">
          <Articles
            articles={recent.map((article) => ({
              ...article,
              meta: `Read ${dayOf(article.readAt)}`,
            }))}
          />
        </Section>
      ) : null}
      {liked.length ? (
        <Section title="You liked">
          <Articles
            articles={liked.map((article) => ({
              ...article,
              meta: `Liked ${dayOf(article.likedAt)}`,
            }))}
          />
        </Section>
      ) : null}
      {reading ? (
        <p className="text-muted-foreground border-t pt-4 text-sm">
          While you&apos;re signed in, we keep the articles you finish and the days you visit. Other
          readers can&apos;t see them, and deleting your account deletes them.
        </p>
      ) : liked.length ? null : (
        <p className="text-muted-foreground text-sm">
          Nothing here yet.{" "}
          <PrefetchLink href="/articles" className="underline underline-offset-4">
            Find something to read
          </PrefetchLink>
          .
        </p>
      )}
    </div>
  )
}
