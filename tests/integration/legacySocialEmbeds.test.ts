import { beforeAll, describe, expect, it, vi } from "vitest"
import { sql, type MigrateUpArgs } from "@payloadcms/db-postgres"
import type { Payload } from "payload"
import type { Article } from "@/payload-types"
import { getPayload } from "./helpers/testUsers"
import { ARTICLE_CONTENT } from "./fixtures/content"
import { up as migrateLegacyEmbeds } from "@/migrations/20261220_214558_legacy_social_embeds"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

const legacyContent = {
  root: {
    type: "root",
    format: "",
    indent: 0,
    version: 1,
    direction: null,
    children: [
      {
        type: "block",
        format: "",
        version: 2,
        fields: {
          id: "legacy-yt",
          blockName: "",
          blockType: "youtubeEmbed",
          url: "https://www.youtube.com/watch?v=Elma9EE2UZs",
        },
      },
    ],
  },
}

describe("legacy_social_embeds migration", () => {
  let payload: Payload
  const ctx = { disableRevalidate: true, skipSocialEmbedSnapshot: true }

  beforeAll(async () => {
    payload = await getPayload()
  })

  it("turns a published article's legacy YouTube block into a Social Embed", async () => {
    const article = await payload.create({
      collection: "articles",
      overrideAccess: true,
      context: ctx,
      data: {
        title: "Legacy Embed Migration",
        content: ARTICLE_CONTENT,
        _status: "published",
      } as unknown as Article,
    })
    const json = JSON.stringify(legacyContent)
    await payload.db.drizzle.execute(
      sql`UPDATE "articles" SET "content" = ${json}::jsonb WHERE "id" = ${article.id}`,
    )
    await payload.db.drizzle.execute(
      sql`UPDATE "_articles_v" SET "version_content" = ${json}::jsonb WHERE "parent_id" = ${article.id}`,
    )

    await migrateLegacyEmbeds({ db: payload.db.drizzle, payload } as unknown as MigrateUpArgs)

    const expected = {
      id: "legacy-yt",
      blockType: "socialEmbed",
      platform: "youtube",
      url: "https://www.youtube.com/watch?v=Elma9EE2UZs",
    }
    const migrated = await payload.findByID({ collection: "articles", id: article.id, depth: 0 })
    expect(migrated.content?.root.children[0]).toMatchObject({ fields: expected })

    const { docs: versions } = await payload.findVersions({
      collection: "articles",
      where: { parent: { equals: article.id } },
      depth: 0,
    })
    expect(versions.length).toBeGreaterThan(0)
    for (const version of versions) {
      expect(version.version.content?.root.children[0]).toMatchObject({ fields: expected })
    }
  })
})
