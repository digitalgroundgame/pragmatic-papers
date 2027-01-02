import type { PayloadRequest } from "payload"

import { type DocSummary, publishedDocs } from "@/utilities/publishedDocs"

import { type Group, publishedGroups } from "./reading/groups"
import { type ArticleRead, loadFacts, loadReads, topicIds, TOPICS_TO_READ } from "./reading/earned"
import { awardFirstComment, awardReading } from "./award"
import { achievementsAndRows } from "./read"
import { findRule } from "./rules"
import type {
  AchievementDoc,
  AchievementReward,
  AchievementUser,
  ResolvedAchievementsConfig,
} from "./types"

const GOALS_SHOWN = 3
/** How far back the newest articles go when looking for one to open. */
const NEWEST = 100

/** An achievement a reader can earn next, and an article to open that gets them closer. */
export interface NextGoal {
  /** The achievement's ID. */
  key: string
  rule: string
  label: string
  /** What to do for it. */
  how: string
  /** The starter achievement it is, which gives it its look. */
  starter: string | null
  article: DocSummary
  /** For a volume: the one the article is in. */
  volume: Pick<Group, "title" | "href" | "number"> | null
  /** For topics: the one they haven't read that the article is about. */
  topic: string | null
  /** For one that takes several articles. */
  progress: { done: number; total: number } | null
  gives: AchievementReward | null
}

/** What `GET /api/achievements/next` answers. */
export interface NextGoals {
  goals: NextGoal[]
}

interface RecentArticle {
  id: string
  topics: string[]
  narrated: boolean
}

interface Step {
  article: string
  volume?: NextGoal["volume"]
  topic?: string
  progress?: NextGoal["progress"]
}

interface Asked {
  req: PayloadRequest
  config: ResolvedAchievementsConfig
  reads: ArticleRead[]
  read: Set<string>
  newest: RecentArticle[]
}

/** The latest published articles, newest first. */
async function newestArticles(
  req: PayloadRequest,
  { reading: { articlesSlug = "articles", topics, narrationField } }: ResolvedAchievementsConfig,
): Promise<RecentArticle[]> {
  const { docs } = await req.payload.find({
    collection: articlesSlug,
    where: { _status: { equals: "published" } },
    select: {
      ...(topics && { [topics.field]: true }),
      ...(narrationField && { [narrationField]: true }),
    } as never,
    sort: "-publishedAt",
    limit: NEWEST,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (docs as unknown as Record<string, unknown>[]).map((doc) => ({
    id: String(doc.id),
    topics: topics ? topicIds(doc[topics.field]) : [],
    narrated: Boolean(narrationField && doc[narrationField]),
  }))
}

/** The volume they're closest to finishing, or the newest one for someone who hasn't started any. */
async function volumeStep({ req, config, read }: Asked): Promise<Step | null> {
  const unread = ({ members }: Group) => members.filter((id) => !read.has(id))
  const groups = (await publishedGroups(req.payload, config.reading.groups, req)) ?? []
  const started = groups
    .filter((group) => unread(group).length < group.members.length)
    .sort((a, b) => unread(a).length - unread(b).length || b.members.length - a.members.length)
  for (const group of [...started, ...groups.slice(0, 1)]) {
    const left = unread(group)
    const open = await publishedDocs(
      req.payload,
      config.reading.articlesSlug ?? "articles",
      left,
      req,
    )
    const article = left[0]
    // It can't be finished while one of its articles isn't published.
    if (!article || !left.every((id) => open.has(id))) continue
    const { members, title, href, number } = group
    return {
      article,
      volume: { title, href, number },
      progress: { done: members.length - left.length, total: members.length },
    }
  }
  return null
}

/** The newest article about a topic they haven't read about. */
async function topicStep({ req, config, reads, read, newest }: Asked): Promise<Step | null> {
  const { topics } = config.reading
  if (!topics) return null
  const { topicsOf } = await loadFacts(req.payload, config.reading, ["fiveTopics"], reads, req)
  const known = new Set([...topicsOf.values()].flat())
  const { docs } = await req.payload.find({
    collection: topics.slug,
    where: { id: { in: [...new Set(newest.flatMap((article) => article.topics))] } },
    select: { [topics.nameField]: true } as never,
    pagination: false,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const names = new Map(
    (docs as unknown as Record<string, unknown>[]).map((doc) => [
      String(doc.id),
      String(doc[topics.nameField]),
    ]),
  )
  for (const article of newest) {
    const topic = article.topics.find((id) => names.has(id) && !known.has(id))
    if (!topic || read.has(article.id)) continue
    return {
      article: article.id,
      topic: names.get(topic),
      progress: { done: Math.min(known.size, TOPICS_TO_READ), total: TOPICS_TO_READ },
    }
  }
  return null
}

const found = (article: number | string | null | undefined): Step | null =>
  article === null || article === undefined ? null : { article: String(article) }

/**
 * What gets someone closer to each rule's achievement, or null when the site has nothing for it
 * (no narrated article, say). Ones they're equally close to are offered in this order.
 */
const STEPS: Record<string, (asked: Asked) => Promise<Step | null>> = {
  firstArticle: async ({ newest }) => found(newest[0]?.id),
  firstListen: async ({ newest }) => found(newest.find(({ narrated }) => narrated)?.id),
  firstComment: async ({ req, config }) => found(await config.discussedArticle(req)),
  firstVolume: volumeStep,
  fiveTopics: topicStep,
}
const STEP_ORDER = Object.keys(STEPS)

/** The achievements with a step that they don't hold and nobody took from them, one per rule. */
async function openAchievements(
  req: PayloadRequest,
  user: AchievementUser,
): Promise<AchievementDoc[]> {
  const { achievements, rows } = await achievementsAndRows(req.payload, user, req)
  return STEP_ORDER.flatMap((rule) => {
    const ofRule = achievements.filter((achievement) => achievement.rule === rule)
    return ofRule.find(({ id }) => !rows.has(String(id))) ?? []
  })
}

/** What this reader can earn next, the one they're closest to first. */
export async function nextGoals(
  req: PayloadRequest,
  user: AchievementUser,
  config: ResolvedAchievementsConfig,
): Promise<NextGoal[]> {
  // An edit to a volume or an article's topics can complete one without a new read, and the award
  // for a first comment can have failed: it isn't saved with the comment.
  await awardReading(req.payload, user.id, config, req)
  const commentedAt = config.firstCommentField && user[config.firstCommentField]
  if (commentedAt && typeof commentedAt === "string") {
    await awardFirstComment(req.payload, user.id, commentedAt, config)
  }
  const open = await openAchievements(req, user)
  if (open.length === 0) return []
  const [byUser, newest] = await Promise.all([
    loadReads(req.payload, user.id, req),
    newestArticles(req, config),
  ])
  const reads = byUser.get(String(user.id)) ?? []
  const asked = { req, config, reads, read: new Set(reads.map(({ article }) => article)), newest }
  const steps = await Promise.all(
    open.map(async (achievement) => {
      const step = await STEPS[achievement.rule]!(asked)
      return step ? [{ achievement, step }] : []
    }),
  )
  const closeness = ({ step: { progress } }: { step: Step }) =>
    progress ? progress.done / progress.total : 0
  const shown = steps
    .flat()
    .sort((a, b) => closeness(b) - closeness(a))
    .slice(0, GOALS_SHOWN)
  const [articles, rewards] = await Promise.all([
    publishedDocs(
      req.payload,
      config.reading.articlesSlug ?? "articles",
      shown.map(({ step }) => step.article),
      req,
    ),
    config.rewardsOf(
      shown.map(({ achievement }) => achievement.id),
      req,
    ),
  ])
  return shown.flatMap(({ achievement: { id, name, rule, key }, step }) => {
    const article = articles.get(step.article)
    if (!article) return []
    return [
      {
        key: String(id),
        rule,
        label: name,
        how: findRule(rule)?.how ?? "",
        starter: key ?? null,
        article,
        volume: step.volume ?? null,
        topic: step.topic ?? null,
        progress: step.progress ?? null,
        gives: rewards.get(String(id)) ?? null,
      },
    ]
  })
}
