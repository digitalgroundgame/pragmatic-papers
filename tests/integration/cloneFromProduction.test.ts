import { createLocalReq, type Payload, type PayloadRequest } from "payload"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

import {
  cloneFromProductionEndpoint,
  productionSearchEndpoint,
  type CloneEvent,
} from "@/collections/Articles/endpoints/cloneFromProduction"
import type { SourceDoc } from "@/collections/Articles/endpoints/cloneFromProduction/source"
import type { User } from "@/payload-types"
import { PRODUCTION_URL } from "@/utilities/getURL"

import { MINIMAL_PNG } from "./fixtures/media"
import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

// Publishing revalidates pages, which needs a Next request; the clone is what's tested here.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

// An admin clones a production article (production's REST API and its image CDN are answered
// here) into the real database, through the endpoints the admin's clone dialog calls.

let payload: Payload
let admin: User

const run = Math.random().toString(36).slice(2, 8)
const slugOf = (name: string) => `${name}-${run}`

const text = (t: string) => ({ type: "text", text: t, version: 1, format: 0, detail: 0 })
const paragraph = (...children: unknown[]) => ({
  type: "paragraph",
  version: 1,
  direction: null,
  format: "",
  indent: 0,
  textFormat: 0,
  children,
})
const richText = (...children: unknown[]) => ({
  root: { type: "root", version: 1, direction: null, format: "", indent: 0, children },
})
const internalLink = (relationTo: string, value: unknown, label: string) => ({
  type: "link",
  version: 3,
  direction: null,
  format: "",
  indent: 0,
  fields: { linkType: "internal", newTab: false, doc: { relationTo, value } },
  children: [text(label)],
})

const image = (id: number): SourceDoc => ({
  id,
  alt: `Picture ${id}`,
  url: `https://cdn.example.com/picture-${run}-${id}.png`,
  caption: null,
  sizes: {},
})

const author: SourceDoc = {
  id: 501,
  name: "Production Writer",
  slug: slugOf("production-writer"),
  affiliation: "DGG",
  biography: null,
  profileImage: null,
  socials: [],
}

const topic: SourceDoc = { id: 601, name: `Courts ${run}`, slug: slugOf("courts") }

const linked: SourceDoc = {
  id: 2,
  title: "The linked article",
  slug: slugOf("linked"),
  content: richText(paragraph(text("Linked body"))),
  authors: [author],
  topics: [],
  heroImage: null,
  narration: null,
  createdBy: null,
  meta: {},
  publishedAt: "2026-04-01T00:00:00.000Z",
}

const source: SourceDoc = {
  id: 1,
  title: "The cloned article",
  slug: slugOf("cloned"),
  content: richText(
    paragraph(text("See "), internalLink("articles", { id: 2, slug: linked.slug }, "this")),
    paragraph(internalLink("pages", { id: 9, slug: "about" }, "about us")),
  ),
  authors: [author],
  topics: [topic],
  heroImage: image(701),
  narration: null,
  createdBy: null,
  meta: { title: "Meta title", description: "Meta description", image: null },
  publishedAt: "2026-05-01T00:00:00.000Z",
  enableMathRendering: true,
}

const volumeNumber = 7000 + Math.floor(Math.random() * 1000)
const volume: SourceDoc = {
  id: 801,
  title: `Volume ${run}`,
  volumeNumber,
  slug: String(volumeNumber),
  description: "A production volume",
  editorsNote: null,
  publishedAt: "2026-05-01T00:00:00.000Z",
  meta: {},
  articles: [1],
}

/** Production's REST API and image CDN, as much of them as a clone reads. */
function stubProduction(articles: SourceDoc[] = [source, linked]) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input))
    if (url.host === "cdn.example.com") {
      return init?.method === "HEAD"
        ? new Response(null, { status: 200 })
        : new Response(MINIMAL_PNG, { headers: { "Content-Type": "image/png" } })
    }
    if (url.origin !== new URL(PRODUCTION_URL).origin) {
      throw new Error(`unexpected request to ${url.href}`)
    }
    const q = url.searchParams
    if (url.pathname === "/api/articles") {
      const slug = q.get("where[slug][equals]")
      const like = q.get("where[title][like]")
      const docs = articles.filter(
        (a) => (!slug || a.slug === slug) && (!like || String(a.title).includes(like)),
      )
      return Response.json({ docs })
    }
    if (url.pathname === "/api/volumes") {
      const id = Number(q.get("where[articles][contains]"))
      return Response.json({ docs: (volume.articles as number[]).includes(id) ? [volume] : [] })
    }
    return new Response("not found", { status: 404 })
  })
}

async function request(user: User | null, body?: unknown, query: Record<string, string> = {}) {
  const req = (await createLocalReq({ user: user ?? undefined }, payload)) as PayloadRequest
  req.query = query
  req.json = async () => body
  return req
}

async function clone(user: User, slug: string): Promise<CloneEvent[]> {
  const response = await cloneFromProductionEndpoint.handler(await request(user, { slug }))
  expect(response.headers.get("Content-Type")).toContain("application/x-ndjson")
  return (await response.text())
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as CloneEvent)
}

const done = (events: CloneEvent[]) => {
  const last = events.at(-1)
  if (last?.type !== "done") throw new Error(`clone did not finish: ${JSON.stringify(last)}`)
  return last
}

beforeAll(async () => {
  payload = await getPayload()
  admin = await createUser("admin")
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("clone from production", () => {
  it("copies the article with its author, topic, image, volume and linked article", async () => {
    stubProduction()
    const events = await clone(admin, source.slug as string)
    const result = done(events)

    expect(result.slug).toBe(source.slug)
    expect(result.created).toEqual({
      articles: 2,
      media: 1,
      topics: 1,
      users: 1,
      volumes: 1,
    })
    expect(events.filter((e) => e.type === "progress").length).toBeGreaterThanOrEqual(6)

    const article = await payload.findByID({ collection: "articles", id: result.id, depth: 1 })
    expect(article).toMatchObject({
      title: "The cloned article",
      _status: "published",
      // Production's flag isn't kept: detectMathBlocks derives it from the content, which has
      // no math.
      enableMathRendering: false,
      publishedAt: "2026-05-01T00:00:00.000Z",
      meta: { title: "Meta title", description: "Meta description" },
    })
    expect(article.authors).toEqual([
      expect.objectContaining({ slug: author.slug, roles: ["writer"] }),
    ])
    expect(article.topics).toEqual([expect.objectContaining({ slug: topic.slug })])
    expect(article.heroImage).toMatchObject({ alt: "Picture 701", mimeType: "image/webp" })

    // The link to a production article points at its local clone; the link to a page,
    // which isn't cloned, points at production.
    const { docs: linkedClones } = await payload.find({
      collection: "articles",
      where: { slug: { equals: linked.slug } },
      depth: 0,
    })
    expect(linkedClones).toHaveLength(1)
    const [first, second] = article.content.root.children as unknown as Array<{
      children: Array<{ fields?: Record<string, unknown> }>
    }>
    const articleLink = first!.children[1]!.fields!
    expect(articleLink.linkType).toBe("internal")
    expect(articleLink.doc).toMatchObject({ relationTo: "articles" })
    const target = (articleLink.doc as { value: number | { id: number } }).value
    expect(typeof target === "number" ? target : target.id).toBe(linkedClones[0]!.id)
    expect(second!.children[0]!.fields).toMatchObject({
      linkType: "custom",
      url: `${PRODUCTION_URL}/about`,
      doc: null,
    })

    const { docs: volumes } = await payload.find({
      collection: "volumes",
      where: { volumeNumber: { equals: volume.volumeNumber } },
      depth: 0,
    })
    expect(volumes).toHaveLength(1)
    expect(volumes[0]!.articles).toEqual([result.id])

    // Nobody can sign in as a cloned writer, not even with a password guessed from who they are.
    const email = `${author.slug}@example.com`
    for (const password of ["", "password", author.slug as string, email, author.name as string]) {
      await expect(
        payload.login({ collection: "users", data: { email, password } }),
      ).rejects.toThrow()
    }
  })

  it("clones again under the next free slug, reusing what's already here", async () => {
    stubProduction()
    const result = done(await clone(admin, source.slug as string))

    expect(result.slug).toBe(`${source.slug}-1`)
    // Author and linked article are matched by slug, topic by name and volume by number; the
    // hero image has no slug, so it is uploaded again.
    expect(result.created).toEqual({ articles: 1, media: 1 })

    const { docs: volumes } = await payload.find({
      collection: "volumes",
      where: { volumeNumber: { equals: volume.volumeNumber } },
      depth: 0,
    })
    expect(volumes[0]!.articles).toHaveLength(2)
  })

  it("reports an article production doesn't have as an error line", async () => {
    stubProduction()
    const events = await clone(admin, "no-such-article")
    expect(events.at(-1)).toEqual({
      type: "error",
      message: 'No published article "no-such-article" on production',
    })
  })

  it("reports production being unreachable as a failed clone", async () => {
    vi.stubGlobal("fetch", async () => new Response("down", { status: 503 }))
    const events = await clone(admin, "anything")
    expect(events.at(-1)).toEqual({
      type: "error",
      message: "Clone failed: Production API returned 503 for /api/articles",
    })
  })

  it("asks for a slug", async () => {
    const response = await cloneFromProductionEndpoint.handler(await request(admin, {}))
    expect(response.status).toBe(400)
  })
})

describe("production search", () => {
  it("lists production's articles and flags those already here", async () => {
    const writer = await createUser("writer")
    const existing = await createArticle({ authors: [writer.id], title: `Existing ${run}` })
    const here: SourceDoc = { id: 3, title: "Already here", slug: existing.slug }
    const missing: SourceDoc = { id: 4, title: "Only on production", slug: slugOf("missing") }
    stubProduction([here, missing])

    const response = await productionSearchEndpoint.handler(await request(admin))
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      docs: [
        { ...here, existsLocally: true },
        { ...missing, existsLocally: false },
      ],
    })
  })

  it("searches by title", async () => {
    stubProduction([
      { id: 5, title: "Courts and judges", slug: slugOf("courts-judges") },
      { id: 6, title: "Elections", slug: slugOf("elections") },
    ])
    const response = await productionSearchEndpoint.handler(
      await request(admin, undefined, { q: "Courts" }),
    )
    const { docs } = (await response.json()) as { docs: SourceDoc[] }
    expect(docs.map((d) => d.title)).toEqual(["Courts and judges"])
  })

  it("answers 502 when production can't be reached", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("offline")
    })
    const response = await productionSearchEndpoint.handler(await request(admin))
    expect(response.status).toBe(502)
  })
})

describe("who can clone", () => {
  it.each(["editor", "writer"] as const)("refuses a %s", async (role) => {
    const user = await createUser(role)
    for (const endpoint of [productionSearchEndpoint, cloneFromProductionEndpoint]) {
      const response = await endpoint.handler(await request(user, { slug: "x" }))
      expect(response.status).toBe(401)
    }
  })

  it("refuses a signed-out request", async () => {
    const response = await productionSearchEndpoint.handler(await request(null))
    expect(response.status).toBe(401)
  })

  it("is off on production, even for an admin", async () => {
    vi.stubEnv("BUILD_ENV", "production")
    for (const endpoint of [productionSearchEndpoint, cloneFromProductionEndpoint]) {
      const response = await endpoint.handler(await request(admin, { slug: "x" }))
      expect(response.status).toBe(403)
    }
  })
})
