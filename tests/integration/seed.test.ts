import type { Article } from "@/payload-types"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { Payload, Where } from "payload"
import { seed } from "@/endpoints/seed"
import { SEEDED_PAGES } from "@/endpoints/seed/configurations"
import {
  ARTICLE_TEMPLATE,
  SUPPORT_SLUG,
  TOPIC_OWN_ASIDE,
  TOPIC_TEMPLATE,
} from "@/endpoints/seed/layouts"
import { WORKFLOW_SLUGS } from "@/endpoints/seed/workflow"
import { getPayload } from "./helpers/testUsers"
import { MINIMAL_PNG } from "./fixtures/media"

// A header-only PCM WAV with no samples; the narration field only accepts
// media whose sniffed mimeType is audio.
function emptyWav(): Uint8Array<ArrayBuffer> {
  const buffer = Buffer.alloc(44)
  buffer.write("RIFF", 0)
  buffer.writeUInt32LE(36, 4)
  buffer.write("WAVEfmt ", 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(8000, 24)
  buffer.writeUInt32LE(16000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write("data", 36)
  buffer.writeUInt32LE(0, 40)
  return new Uint8Array(buffer)
}

// Runs the real seed the way `pnpm dev:db-seed` does: outside a Next.js
// request, so any revalidatePath/revalidateTag that slips past
// `disableRevalidate` throws here.
describe("seed outside Next.js", () => {
  let payload: Payload
  const context = { disableRevalidate: true }

  const count = async (collection: "articles" | "volumes" | "pages" | "users") =>
    (await payload.count({ collection })).totalDocs

  beforeAll(async () => {
    payload = await getPayload()
    // Keeps the test off the network: remote images become one tiny PNG and
    // the narration audio an empty WAV.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.endsWith(".mp3")
          ? new Response(emptyWav(), { status: 200 })
          : new Response(new Uint8Array(MINIMAL_PNG), { status: 200 }),
      ),
    )
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it("seeds an empty database", async () => {
    await seed(payload, undefined, context)

    expect(await count("articles")).toBeGreaterThan(0)
    expect(await count("volumes")).toBe(4)
    const home = await payload.find({ collection: "pages", where: { slug: { equals: "home" } } })
    expect(home.docs).toHaveLength(1)
    const header = await payload.findGlobal({ slug: "header" })
    expect(header.navItems?.length).toBeGreaterThan(0)
    const recommendations = await payload.findGlobal({ slug: "article-recommendations" })
    expect(recommendations.rankings?.length).toBeGreaterThan(0)
    const siteSettings = await payload.findGlobal({ slug: "site-settings" })
    expect(siteSettings.experiments).toMatchObject({
      newsreel: true,
      interactives: true,
      tableOfContents: true,
    })
    const plugins = await payload.findGlobal({ slug: "plugins" })
    expect(plugins.switches).toEqual({
      docs: true,
      notifications: true,
      tours: true,
      sso: true,
      comments: true,
      achievements: true,
      likes: true,
      invites: true,
    })
  }, 300_000)

  it("creates every page its manifest lists, published", async () => {
    const collections = {
      articles: "articles",
      volumes: "volumes",
      topics: "topics",
      interactives: "interactives",
      contributors: "users",
    } as const
    const undrafted = new Set(["topics", "users"])
    const missing: string[] = []
    for (const { path } of SEEDED_PAGES) {
      const [first = "home", second] = path.split("/").filter(Boolean)
      // The admin and the app's own routes (/docs, /account) aren't documents.
      if (first === "admin" || first === "docs" || first === "account") continue
      const collection = second ? collections[first as keyof typeof collections] : "pages"
      if (!collection) {
        missing.push(path)
        continue
      }
      const slug = second ?? first
      const where: Where = undrafted.has(collection)
        ? { slug: { equals: slug } }
        : { slug: { equals: slug }, _status: { equals: "published" } }
      const { totalDocs } = await payload.count({ collection, where })
      if (totalDocs === 0) missing.push(path)
    }
    expect(missing).toEqual([])
  })

  it("arranges the section templates, topic asides and landing page as an editor would", async () => {
    const page = async (slug: string) =>
      (await payload.find({ collection: "pages", where: { slug: { equals: slug } }, depth: 0 }))
        .docs[0]
    const topic = async (slug: string) =>
      (await payload.find({ collection: "topics", where: { slug: { equals: slug } }, depth: 0 }))
        .docs[0]
    const panels = (aside: { source: string; title?: string | null }[] | null | undefined) =>
      aside?.map(({ source, title }) => ({ source, title: title ?? undefined }))
    const expected = (aside: { source: string; title?: string | null }[]) =>
      aside.map(({ source, title }) => ({ source, title: title ?? undefined }))

    expect(panels((await page("articles"))?.template?.aside)).toEqual(expected(ARTICLE_TEMPLATE))
    expect(panels((await page("topics"))?.template?.aside)).toEqual(expected(TOPIC_TEMPLATE))

    const politics = await topic("politics")
    expect(politics?.customAside).toBe(true)
    expect(panels(politics?.aside)).toEqual(expected(TOPIC_OWN_ASIDE))
    const epistemology = await topic("epistemology")
    expect(epistemology?.customAside).toBe(true)
    expect(epistemology?.aside ?? []).toEqual([])
    expect((await topic("philosophy"))?.customAside).toBe(false)

    const support = await page(SUPPORT_SLUG)
    expect(support?.layout.map((block) => block.blockType)).toEqual([
      "content",
      "cta",
      "newsletterSignup",
      "content",
      "merch",
    ])
    const header = await payload.findGlobal({ slug: "header", depth: 0 })
    expect(header.actions?.[0]?.link?.reference).toEqual({
      relationTo: "pages",
      value: support?.id,
    })
  })

  it("leaves an article in each state of publishing", async () => {
    const find = async (slug: string, draft: boolean) =>
      (
        await payload.find({
          collection: "articles",
          where: { slug: { equals: slug } },
          draft,
          trash: true,
          depth: 0,
          overrideAccess: true,
        })
      ).docs[0]
    const readersSee = async (slug: string) =>
      (
        await payload.count({
          collection: "articles",
          where: { slug: { equals: slug }, _status: { equals: "published" } },
        })
      ).totalDocs > 0

    expect(await readersSee(WORKFLOW_SLUGS.draft)).toBe(false)
    expect((await find(WORKFLOW_SLUGS.sharedDraft, true))?.authors).toHaveLength(2)
    expect(await readersSee(WORKFLOW_SLUGS.editsPending)).toBe(true)
    expect((await find(WORKFLOW_SLUGS.editsPending, true))?._status).toBe("draft")
    expect(await readersSee(WORKFLOW_SLUGS.unpublished)).toBe(false)
    expect((await find(WORKFLOW_SLUGS.trashed, false))?.deletedAt).toBeTruthy()

    const suggestions = await payload.find({
      collection: "suggestions",
      depth: 1,
      sort: "createdAt",
    })
    expect(
      suggestions.docs.map(({ article, status, messages }) => [
        (article as Article).slug,
        status,
        messages?.length,
      ]),
    ).toEqual([
      [WORKFLOW_SLUGS.suggested, "open", 0],
      [WORKFLOW_SLUGS.suggestionAnswered, "fixed", 0],
      [WORKFLOW_SLUGS.suggestionAnswered, "open", 3],
    ])

    const scheduled = await find(WORKFLOW_SLUGS.scheduled, true)
    const jobs = await payload.find({
      collection: "payload-jobs",
      where: { taskSlug: { equals: "schedulePublish" } },
      overrideAccess: true,
    })
    expect(jobs.docs.map((job) => (job.input as { doc?: { value?: number } }).doc?.value)).toEqual([
      scheduled?.id,
    ])
  })

  it("starts a comment thread from the member account", async () => {
    const comments = await payload.find({
      collection: "comments",
      sort: "createdAt",
      depth: 1,
      overrideAccess: true,
    })
    expect(comments.docs).toHaveLength(3)
    expect(comments.docs.map((c) => (c.author as { email?: string } | null)?.email)).toEqual([
      "member@example.com",
      "writer1@example.com",
      "member@example.com",
    ])
  })

  it("re-seeds over its own data, ranked articles included", async () => {
    const before = {
      articles: await count("articles"),
      volumes: await count("volumes"),
      pages: await count("pages"),
      users: await count("users"),
    }

    await seed(payload, undefined, context)

    expect({
      articles: await count("articles"),
      volumes: await count("volumes"),
      pages: await count("pages"),
      users: await count("users"),
    }).toEqual(before)
  }, 300_000)

  it("seeds only what a deploy seeds, plus the accounts, with the fresh preset", async () => {
    const leftover = { link: { type: "custom" as const, url: "/about", label: "About" } }
    await payload.updateGlobal({ slug: "header", context, data: { navItems: [leftover] } })
    await payload.updateGlobal({
      slug: "footer",
      context,
      data: { navItems: [leftover], copyright: { type: "custom", url: "/", label: "Seeded" } },
    })

    await seed(payload, undefined, context, { preset: "fresh" })

    expect(await count("articles")).toBe(0)
    expect(await count("volumes")).toBe(0)
    const users = await payload.find({ collection: "users", limit: 0, depth: 0 })
    expect(users.docs.map((user) => user.email)).toEqual(
      expect.arrayContaining(["admin@example.com", "writer1@example.com", "member@example.com"]),
    )
    const pages = await payload.find({ collection: "pages", draft: true, depth: 0, limit: 0 })
    expect(pages.docs.map((page) => [page.slug, page._status]).sort()).toEqual([
      ["articles", "draft"],
      ["topics", "draft"],
    ])
    const plugins = await payload.findGlobal({ slug: "plugins" })
    expect(Object.values(plugins.switches ?? {})).not.toContain(true)
    const header = await payload.findGlobal({ slug: "header" })
    expect([header.navItems, header.actions]).toEqual([[], []])
    const footer = await payload.findGlobal({ slug: "footer" })
    expect([footer.layout, footer.navItems, footer.socials]).toEqual([[], [], []])
    expect(footer.copyright?.label ?? null).toBeNull()
  }, 300_000)

  it("brings the starter pages back when the fresh preset runs again", async () => {
    await seed(payload, undefined, context, { preset: "fresh" })
    expect(await payload.kv.has("seeded:pages:topics")).toBe(true)

    await seed(payload, undefined, context, { preset: "fresh" })

    const pages = await payload.find({ collection: "pages", draft: true, depth: 0, limit: 0 })
    expect(pages.docs.map((page) => page.slug).sort()).toEqual(["articles", "topics"])
  }, 300_000)
})
