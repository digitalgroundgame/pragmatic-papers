import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"
import { createArticle } from "../helpers/content"
import { createUser, getPayload } from "../helpers/testUsers"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/hooks/purgeEdgeCache", () => ({ purgeEdgeCache: vi.fn() }))

/** The `authors` field's options, on a real save: who an article may credit. */
let payload: Payload
let editor: User

beforeAll(async () => {
  payload = await getPayload()
  editor = await createUser("editor")
})

const publish = (id: number, authors: number[]) =>
  payload.update({
    collection: "articles",
    id,
    user: editor,
    overrideAccess: false,
    context: { disableRevalidate: true },
    data: { title: "Edited since", authors, _status: "published" },
  })

describe("an article's authors", () => {
  it("still saves when a credited author has lost their writer role", async () => {
    const author = await createUser("writer")
    const article = await createArticle({ authors: [author.id] })
    const demoted = await payload.update({
      collection: "users",
      id: author.id,
      overrideAccess: true,
      context: { disableRevalidate: true },
      data: { roles: ["member"] },
    })
    expect(demoted).toMatchObject({ roles: ["member"], publicProfile: true })

    const saved = await publish(article.id, [author.id])

    expect(saved.title).toBe("Edited since")
    expect(saved.authors).toEqual([expect.objectContaining({ id: author.id })])
  })

  it("refuses a member no article has credited", async () => {
    const [writer, member] = await Promise.all([createUser("writer"), createUser("member")])
    expect(member.publicProfile).toBe(false)
    const article = await createArticle({ authors: [writer.id] })

    await expect(publish(article.id, [writer.id, member.id])).rejects.toMatchObject({
      data: { errors: [expect.objectContaining({ path: "authors" })] },
    })
  })
})
