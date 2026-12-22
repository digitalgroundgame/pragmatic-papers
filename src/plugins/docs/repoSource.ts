import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"

import { DOCS_DIR, listDocFiles } from "./repoDocFiles"

/** The repo's Markdown for a doc, as this release ships it; null when the repo has no such doc. */
export async function repoSource(slug: string, dir = DOCS_DIR): Promise<string | null> {
  if (!existsSync(dir)) return null
  const entry = (await listDocFiles(dir)).find((doc) => doc.slug === slug)
  return entry ? readFile(entry.file, "utf8") : null
}
