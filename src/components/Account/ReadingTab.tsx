"use client"

import { ArrowRightIcon } from "lucide-react"
import React from "react"

import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { Tile, TileList } from "@/components/Tile"
import { LinkButton } from "@/components/ui/link-button"
import { Skeleton } from "@/components/ui/skeleton"
import type { MyReading } from "@/plugins/achievements"
import type { GroupProgress } from "@/plugins/achievements/reading/types"
import type { MyLikes } from "@/plugins/likes"
import type { DocSummary } from "@/utilities/publishedDocs"
import { cn } from "@/utilities/utils"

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

const volumeName = ({ title, number }: Pick<GroupProgress, "title" | "number">) =>
  number === null ? title : `Volume ${number}`

/** The title without a "Volume 3:" of its own, which the line above it says. */
const shortTitle = ({ title, number }: GroupProgress) =>
  (number !== null && title.replace(new RegExp(`^volume ${number}\\b[:\\s–-]*`, "i"), "")) || title

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="space-y-6">
    <h2 className="md:text-3xl">{title}</h2>
    {children}
  </section>
)

/** One bar per article, the read ones filled. */
const Progress: React.FC<Pick<GroupProgress, "articles" | "read">> = ({ articles, read }) => (
  <div role="img" aria-label={`${read} of ${articles} articles read`} className="flex gap-1">
    {Array.from({ length: articles }, (_, i) => (
      <span
        key={i}
        className={cn("h-2 flex-1 rounded-xs", i < read ? "bg-foreground" : "bg-foreground/15")}
      />
    ))}
  </div>
)

const Volume: React.FC<{ volume: GroupProgress }> = ({ volume }) => {
  const { href, number, articles, read } = volume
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
          {read === articles ? "Finished" : `${read} of ${articles} read`}
        </p>
      </div>
      <Progress articles={articles} read={read} />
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

/** What the reader has under way, read and liked. */
export const ReadingTab: React.FC<{
  /** Undefined while they load, null while their feature is switched off. */
  reading: MyReading | null | undefined
  likes: MyLikes | null | undefined
}> = ({ reading, likes }) => {
  if (reading === undefined) {
    return (
      <div className="space-y-6" role="status" aria-label="Loading your reading">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    )
  }

  const { next, volumes, recent = [] } = reading ?? {}
  const liked = likes?.articles ?? []
  const started = volumes?.some(({ read }) => read > 0)
  return (
    <div className="space-y-12">
      {next ? (
        <section className="space-y-3">
          <p className="text-brand-text font-serif text-xs font-bold tracking-widest uppercase">
            Next in {volumeName(next.volume)}
          </p>
          <h2 className="leading-tight md:text-3xl">{next.title}</h2>
          <LinkButton variant="branded" href={next.href}>
            Finish the volume <ArrowRightIcon />
          </LinkButton>
        </section>
      ) : null}
      {volumes?.length ? (
        <Section title={started ? "Your volumes" : "Start with a volume"}>
          <ul className="space-y-6">
            {volumes.map((volume) => (
              <Volume key={volume.href} volume={volume} />
            ))}
          </ul>
        </Section>
      ) : null}
      {recent.length ? (
        <Section title="Lately">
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
