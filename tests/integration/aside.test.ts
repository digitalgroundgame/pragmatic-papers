import { sql } from "@payloadcms/db-postgres"
import type { Payload } from "payload"
import { createElement, Fragment, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeAll, describe, expect, it, vi } from "vitest"

import {
  ContributorsPanel,
  LatestVolumePanel,
  MostReadPanel,
  RelatedTopicsPanel,
  TopicsPanel,
} from "@/components/Aside"
import { articleCountsByTopic, topicCovers } from "@/data/topics"
import type { Article, Topic, User } from "@/payload-types"

import { createArticle, createVolume } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// The aside's panels run hand-written SQL; these run it against the migrated schema, so a
// renamed table or column fails here rather than as a 500 on /topics and /search.

vi.mock("next/headers", () => ({ draftMode: async () => ({ isEnabled: false }) }))

let payload: Payload
let courts: Topic
let judges: Topic
let writer: User
let popular: Article
let quiet: Article

const html = async (node: Promise<ReactNode>): Promise<string> =>
  renderToStaticMarkup(createElement(Fragment, null, await node))

const topic = (name: string) =>
  payload.create({
    collection: "topics",
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { name, slug: name.toLowerCase() } as unknown as Topic,
  })

const tag = (article: Article, topics: Topic[]) =>
  payload.update({
    collection: "articles",
    id: article.id,
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { topics: topics.map((t) => t.id) },
  })

beforeAll(async () => {
  payload = await getPayload()
  writer = await createUser("writer")
  courts = await topic("Courts")
  judges = await topic("Judges")
  popular = await createArticle({ authors: [writer.id], title: "Popular article" })
  quiet = await createArticle({ authors: [writer.id], title: "Quiet article" })
  const draft = await createArticle({ authors: [writer.id], _status: "draft", title: "Draft" })
  await tag(popular, [courts, judges])
  await tag(quiet, [courts])
  await createVolume({ articles: [popular.id, quiet.id] })

  const today = sql`(now() at time zone 'utc')::date`
  await payload.db.drizzle.execute(sql`
    INSERT INTO article_views (article_id, day, views) VALUES
      (${popular.id}, ${today}, 9),
      (${quiet.id}, ${today} - 1, 2),
      (${quiet.id}, ${today} - 30, 100),
      (${draft.id}, ${today}, 50)
  `)
})

describe("aside panels against Postgres", () => {
  it("ranks the week's published reads, overall and in a topic", async () => {
    const overall = await html(MostReadPanel({}))
    expect(overall.indexOf("Popular article")).toBeLessThan(overall.indexOf("Quiet article"))
    expect(overall).not.toContain("Draft")

    expect(await html(MostReadPanel({ topicId: judges.id }))).not.toContain("Quiet article")
  })

  it("counts topics, related topics and contributors", async () => {
    const topics = await html(TopicsPanel())
    expect(topics).toContain("/topics/courts")
    expect(topics).toContain("/topics/judges")

    const related = await html(RelatedTopicsPanel({ topicId: courts.id }))
    expect(related).toContain("/topics/judges")
    expect(related).not.toContain("/topics/courts")

    const people = await html(ContributorsPanel({ topicId: courts.id }))
    expect(people).toContain("2 articles")
  })

  it("links the newest published volume with its article count", async () => {
    const volume = await html(LatestVolumePanel())
    expect(volume).toContain("2 articles")
  })

  it("counts each topic's published articles, and finds covers", async () => {
    const counts = await articleCountsByTopic()
    expect(counts.get(courts.id)).toBe(2)
    expect(counts.get(judges.id)).toBe(1)
    // The articles have no meta image, so no topic has a cover: the query running is the point.
    expect(await topicCovers()).toEqual(new Map())
  })
})
