import { MigrateDownArgs, MigrateUpArgs, sql } from "@payloadcms/db-postgres"

/**
 * Rewrites the per-platform embed blocks (`youtubeEmbed`, `twitterEmbed`, …) in article content
 * into `socialEmbed` blocks with the same URL, so their configs can leave the editor. The new
 * blocks have no snapshot, so they render from a live oEmbed fetch, as the old ones did, until
 * an editor next saves the article.
 */
export const LEGACY_EMBED_PLATFORMS: Record<string, string> = {
  blueSkyEmbed: "bluesky",
  redditEmbed: "reddit",
  tiktokEmbed: "tiktok",
  twitterEmbed: "twitter",
  youtubeEmbed: "youtube",
}

const LEGACY_PATTERN = `"blockType":\\s*"(${Object.keys(LEGACY_EMBED_PLATFORMS).join("|")})"`

/** The Lexical tree with every legacy embed block rewritten, or null when it holds none. */
export function rewriteLegacyEmbeds(content: unknown): unknown {
  let changed = false
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== "object") return node
    const record = node as Record<string, unknown>
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(record)) out[key] = walk(value)
    const fields = record.fields as Record<string, unknown> | undefined
    const platform =
      record.type === "block" && typeof fields?.blockType === "string"
        ? LEGACY_EMBED_PLATFORMS[fields.blockType]
        : undefined
    if (platform) {
      changed = true
      out.fields = { ...(out.fields as object), blockType: "socialEmbed", platform }
    }
    return out
  }
  const result = walk(content)
  return changed ? result : null
}

const COLUMNS = [
  ["articles", "content"],
  ["_articles_v", "version_content"],
] as const

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const [table, column] of COLUMNS) {
    const { rows } = await db.execute(
      sql.raw(
        `SELECT "id", "${column}" AS "content" FROM "${table}" WHERE "${column}"::text ~ '${LEGACY_PATTERN}'`,
      ),
    )
    for (const row of rows as { id: number; content: unknown }[]) {
      const content = typeof row.content === "string" ? JSON.parse(row.content) : row.content
      const rewritten = rewriteLegacyEmbeds(content)
      if (!rewritten) continue
      await db.execute(
        sql`UPDATE ${sql.identifier(table)} SET ${sql.identifier(column)} = ${JSON.stringify(rewritten)}::jsonb WHERE "id" = ${row.id}`,
      )
    }
  }
}

// Not reversible: once rewritten, a legacy block can't be told from one made as `socialEmbed`.
export async function down(_args: MigrateDownArgs): Promise<void> {}
