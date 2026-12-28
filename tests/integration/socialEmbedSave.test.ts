import type { Payload } from "payload"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import type { Article, SocialEmbedBlock, User } from "@/payload-types"

import { createUser, getPayload } from "./helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const POST = "https://x.com/a/status/1"
const OTHER_POST = "https://x.com/a/status/2"

let payload: Payload
let editor: User

/** How the platforms answer, by the post asked for. Nothing here reaches a real one. */
const oEmbed = vi.fn<(post: string) => Response>()

const tweet = (text: string) =>
  Response.json({
    type: "rich",
    version: "1.0",
    html: `<blockquote class="twitter-tweet"><p>${text}</p></blockquote>`,
  })

type Embed = Partial<SocialEmbedBlock>

const contentWith = (embed: Embed): Article["content"] => ({
  root: {
    type: "root",
    direction: "ltr",
    format: "",
    indent: 0,
    version: 1,
    children: [
      {
        type: "block",
        version: 2,
        format: "",
        fields: { id: "embed", blockType: "socialEmbed", ...embed },
      },
    ],
  },
})

const embedOf = (article: Article): SocialEmbedBlock =>
  (article.content.root.children[0] as unknown as { fields: SocialEmbedBlock }).fields

let count = 0
const publish = async (embed: Embed): Promise<Article> =>
  payload.create({
    collection: "articles",
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: {
      title: "Embed",
      slug: `social-embed-save-${++count}`,
      authors: [editor.id],
      content: contentWith(embed),
      _status: "published",
    } as unknown as Article,
  })

const save = (article: Article, embed: Embed): Promise<Article> =>
  payload.update({
    collection: "articles",
    id: article.id,
    overrideAccess: true,
    context: { disableRevalidate: true },
    data: { content: contentWith(embed), _status: "published" },
  })

beforeAll(async () => {
  payload = await getPayload()
  editor = await createUser("editor")
})

beforeEach(() => {
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input)
    return oEmbed(url.searchParams.get("url") ?? "")
  })
})

afterEach(() => {
  oEmbed.mockReset()
  vi.unstubAllGlobals()
})

describe("saving an article with a social embed", () => {
  it("keeps the post it has when a later save can't reach the platform", async () => {
    oEmbed.mockImplementation(() => tweet("First post"))
    const article = await publish({ url: POST })
    const saved = embedOf(article)
    expect(saved).toMatchObject({ platform: "twitter", snapshot: { status: "ok", url: POST } })

    oEmbed.mockImplementation(() => new Response("", { status: 503 }))
    expect(embedOf(await save(article, saved)).snapshot).toEqual(saved.snapshot)
  })

  it("never keeps the last post under a new link", async () => {
    oEmbed.mockImplementation(() => tweet("First post"))
    const article = await publish({ url: POST })

    oEmbed.mockImplementation(() => new Response("", { status: 503 }))
    const swapped = embedOf(await save(article, { ...embedOf(article), url: OTHER_POST }))

    expect(swapped.snapshot).toMatchObject({ url: OTHER_POST, status: "error" })
    expect(JSON.stringify(swapped)).not.toContain("First post")
  })

  it("follows a new link to another platform", async () => {
    oEmbed.mockImplementation(() => tweet("First post"))
    const article = await publish({ url: POST })

    oEmbed.mockImplementation(() =>
      Response.json({ type: "video", version: "1.0", title: "A video", html: "<iframe></iframe>" }),
    )
    const url = "https://www.youtube.com/shorts/abc"
    const swapped = embedOf(await save(article, { ...embedOf(article), url }))

    expect(swapped).toMatchObject({
      platform: "youtube",
      snapshot: { url, status: "ok", title: "A video" },
    })
    expect(swapped.snapshot?.html).toBeFalsy()
  })

  it("won't publish a link it can't embed", async () => {
    await expect(publish({ url: "https://www.reddit.com/r/a/s/AbC123" })).rejects.toThrow(/URL/)
  })
})
