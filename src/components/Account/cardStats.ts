import type { MyReading } from "@/plugins/achievements"

interface CardStat {
  label: string
  count: (reading: MyReading) => number | null
  one: string
  many: string
}

/** The totals a card can show. */
export const CARD_STATS = {
  articles: {
    label: "Articles read",
    count: (reading) => reading.articlesRead,
    one: "article read",
    many: "articles read",
  },
  volumes: {
    label: "Volumes read",
    count: (reading) => reading.volumesRead,
    one: "volume read",
    many: "volumes read",
  },
  days: {
    label: "Days visited",
    count: (reading) => reading.daysVisited,
    one: "day visited",
    many: "days visited",
  },
  streak: {
    label: "Days in a row",
    count: (reading) => reading.currentStreak,
    one: "day in a row",
    many: "days in a row",
  },
  longest: {
    label: "Longest streak",
    count: (reading) => reading.longestStreak,
    one: "longest streak",
    many: "longest streak",
  },
} satisfies Record<string, CardStat>

export type CardStatName = keyof typeof CARD_STATS

const FIRST_STATS: CardStatName[] = ["articles", "volumes", "days"]

/** How many of them a card shows. */
export const STATS_SHOWN = FIRST_STATS.length

export const isCardStat = (value: unknown): value is CardStatName =>
  typeof value === "string" && Object.hasOwn(CARD_STATS, value)

/** Whether the site counts it: one without volumes has no volumes read. */
export const isCounted = (name: CardStatName, reading: MyReading | undefined): boolean =>
  !reading || CARD_STATS[name].count(reading) !== null

export const statsOf = (
  picked: CardStatName[] | undefined,
  reading: MyReading | undefined,
): CardStatName[] => (picked ?? FIRST_STATS).filter((name) => isCounted(name, reading))
