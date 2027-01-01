import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import { relationshipId } from "@/utilities/relationships"

import { READS_SLUG } from "./constants"
import { publishedGroups } from "./groups"
import type { ReadingOptions } from "./types"

/** How many topics a `fiveTopics` achievement takes. */
export const TOPICS_TO_READ = 5

/** An article someone read. */
export interface ArticleRead {
  article: string
  readAt: string
  listenedAt: string | null
}

/** What the rules ask about the articles themselves. */
export interface ReadingFacts {
  /** The articles in each published group (volume). */
  groups: string[][]
  topicsOf: Map<string, string[]>
}

const earliest = (times: (string | null)[]): string | null =>
  times.filter((time) => time !== null).sort()[0] ?? null

/** When all of `members` had been read, or null while one hasn't. */
function finishedAt(members: string[], readAt: Map<string, string>): string | null {
  const times = members.map((id) => readAt.get(id))
  return times.every((time) => time !== undefined) ? (times.sort().at(-1) ?? null) : null
}

/** When each rule about reading was earned, by someone with these reads; null if it isn't yet. */
const READING_RULES: Record<string, (reads: ArticleRead[], facts: ReadingFacts) => string | null> =
  {
    firstArticle: (reads) => earliest(reads.map(({ readAt }) => readAt)),
    firstListen: (reads) => earliest(reads.map(({ listenedAt }) => listenedAt)),
    firstVolume: (reads, { groups }) => {
      const readAt = new Map(reads.map((read) => [read.article, read.readAt]))
      return earliest(groups.map((members) => finishedAt(members, readAt)))
    },
    fiveTopics: (reads, { topicsOf }) => {
      const topics = new Set<string>()
      for (const read of [...reads].sort((a, b) => a.readAt.localeCompare(b.readAt))) {
        for (const topic of topicsOf.get(read.article) ?? []) topics.add(topic)
        if (topics.size >= TOPICS_TO_READ) return read.readAt
      }
      return null
    },
  }

export const READING_RULE_KEYS = Object.keys(READING_RULES)

export const earnedByReading = (
  rule: string,
  reads: ArticleRead[],
  facts: ReadingFacts,
): string | null => READING_RULES[rule]?.(reads, facts) ?? null

/** Everyone's reads, or one reader's, by user ID. */
export async function loadReads(
  payload: Payload,
  user: number | string | null,
  req?: Partial<PayloadRequest>,
): Promise<Map<string, ArticleRead[]>> {
  const { docs } = await payload.find({
    collection: READS_SLUG as CollectionSlug,
    where: user === null ? undefined : { user: { equals: user } },
    select: { user: true, article: true, readAt: true, listenedAt: true } as never,
    sort: "-readAt",
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const byUser = new Map<string, ArticleRead[]>()
  for (const doc of docs as unknown as Record<string, unknown>[]) {
    const reader = relationshipId(doc.user as never)
    const article = relationshipId(doc.article as never)
    if (reader === null || article === null) continue
    const reads = byUser.get(String(reader)) ?? []
    reads.push({
      article: String(article),
      readAt: String(doc.readAt),
      listenedAt: typeof doc.listenedAt === "string" ? doc.listenedAt : null,
    })
    byUser.set(String(reader), reads)
  }
  return byUser
}

/** The topics of each of these articles. */
async function loadTopics(
  payload: Payload,
  { articlesSlug = "articles", topics }: ReadingOptions,
  articles: string[],
  req?: Partial<PayloadRequest>,
): Promise<Map<string, string[]>> {
  if (!topics || articles.length === 0) return new Map()
  const { docs } = await payload.find({
    collection: articlesSlug,
    where: { id: { in: articles } },
    select: { [topics.field]: true } as never,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return new Map(
    (docs as unknown as Record<string, unknown>[]).map((doc) => [
      String(doc.id),
      topicIds(doc[topics.field]),
    ]),
  )
}

/** The IDs in an article's topics field. */
export const topicIds = (value: unknown): string[] =>
  (Array.isArray(value) ? value : []).flatMap((topic) => {
    const id = relationshipId(topic as never)
    return id === null ? [] : [String(id)]
  })

/** What these rules need to know about the articles in `reads`, and nothing else. */
export async function loadFacts(
  payload: Payload,
  options: ReadingOptions,
  rules: string[],
  reads: ArticleRead[],
  req?: Partial<PayloadRequest>,
): Promise<ReadingFacts> {
  const articles = [...new Set(reads.map(({ article }) => article))]
  const [groups, topicsOf] = await Promise.all([
    rules.includes("firstVolume") ? publishedGroups(payload, options.groups, req) : null,
    rules.includes("fiveTopics")
      ? loadTopics(payload, options, articles, req)
      : new Map<string, string[]>(),
  ])
  return { groups: (groups ?? []).map(({ members }) => members), topicsOf }
}
