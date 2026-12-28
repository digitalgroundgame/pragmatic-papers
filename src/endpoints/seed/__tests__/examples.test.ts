import type { Media, User } from "@/payload-types"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { createSocialEmbedBlock, SOCIAL_MEDIA_URLS } from "../features/social-embeds"
import { createImportedLegacyExample } from "../examples/importedLegacy"
import { createLongFormExample } from "../examples/longForm"
import { createNewsBriefExample } from "../examples/newsBrief"
import { createTechnicalNoteExample } from "../examples/technicalNote"

const writers = [1, 2, 3, 4, 5].map((id) => ({ id, roles: ["writer"] }) as User)
const narrator = { id: 9, roles: ["narrator"] } as User
const media = [1, 2, 3, 4].map((id) => ({ id }) as Media)

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () => new Response(new Uint8Array([1]), { headers: { "content-type": "audio/mpeg" } }),
    ),
  )
  return () => vi.unstubAllGlobals()
})

interface Created {
  context?: Record<string, unknown>
  collection: string
  data: Record<string, unknown>
}

function fakePayload() {
  const created: Created[] = []
  let nextId = 100
  const create = vi.fn(async (args: Created) => {
    created.push(args)
    return { id: nextId++ }
  })
  const payload = { create, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } } as never
  const articleArgs = () => created.find((args) => args.collection === "articles")!
  const article = () => articleArgs().data
  return { payload, created, article, articleArgs }
}

function blockTypes(content: unknown): string[] {
  const found: string[] = []
  const walk = (node: unknown) => {
    if (!node || typeof node !== "object") return
    const { fields, children, root } = node as {
      fields?: { blockType?: string }
      children?: unknown[]
      root?: unknown
    }
    if (fields?.blockType) found.push(fields.blockType)
    children?.forEach(walk)
    if (root) walk(root)
  }
  walk(content)
  return found
}

describe("the long-form example", () => {
  it("credits four writers, lists its headings and carries footnotes, math and a narration", async () => {
    const { payload, created, article } = fakePayload()
    await createLongFormExample(payload, writers, media, { narrator, citedArticleId: 7 })

    const data = article()
    expect(data.authors).toEqual([1, 2, 3, 4])
    expect(data.showTableOfContents).toBe(true)
    expect(data.narration).toBe(100)
    expect(created[0]).toMatchObject({ collection: "media", data: { narrator: 9 } })
    expect(blockTypes(data.content)).toEqual(
      expect.arrayContaining(["footnote", "inlineMathBlock", "displayMathBlock"]),
    )
    expect(JSON.stringify(data.content)).toContain('"relationTo":"articles","value":7')
  })

  it("leaves out the narration and the cited article when it has neither", async () => {
    const { payload, created, article } = fakePayload()
    await createLongFormExample(payload, writers, media)

    expect(created.map((args) => args.collection)).toEqual(["articles"])
    expect(article().narration).toBeUndefined()
    expect(JSON.stringify(article().content)).not.toContain('"type":"reference"')
  })
})

describe("the news brief", () => {
  it("is published today by one writer, with a banner, embeds and a timeline", async () => {
    const { payload, article, articleArgs } = fakePayload()
    await createNewsBriefExample(payload, writers, media)

    const data = article()
    expect(articleArgs().context).toMatchObject({ skipSocialEmbedSnapshot: true })
    expect(data.authors).toEqual([1])
    expect(String(data.publishedAt).slice(0, 10)).toBe(new Date().toISOString().slice(0, 10))
    expect(blockTypes(data.content)).toEqual(["banner", "socialEmbed", "socialEmbed", "timeline"])
  })

  it.each(SOCIAL_MEDIA_URLS)(
    "says which link its $platform snapshot is from, so a failed fetch keeps it",
    (item) => {
      const { fields } = createSocialEmbedBlock(item)
      expect(fields.snapshot?.url).toBe(fields.url)
    },
  )
})

describe("the technical note", () => {
  it("has a warning banner, inline math and code in two languages", async () => {
    const { payload, article } = fakePayload()
    await createTechnicalNoteExample(payload, writers, media)

    const types = blockTypes(article().content)
    expect(types[0]).toBe("banner")
    expect(types.filter((type) => type === "code")).toHaveLength(2)
    expect(types).toContain("inlineMathBlock")
  })
})

describe("the imported legacy article", () => {
  it("is years old, links its Substack post and keeps the old embed blocks", async () => {
    const { payload, article } = fakePayload()
    await createImportedLegacyExample(payload, writers, media)

    const data = article()
    expect(data.publishedAt).toBe("2023-03-14T15:00:00.000Z")
    expect(data.syndicateToSubstack).toBe(true)
    expect(data.substackUrl).toMatch(/^https:\/\/\w+\.substack\.com\/p\//)
    expect(blockTypes(data.content)).toEqual(["redditEmbed", "youtubeEmbed", "twitterEmbed"])
  })
})
