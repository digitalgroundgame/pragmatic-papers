import { unstable_cache } from "next/cache"

import { siteRepo } from "@/integrations"
import type { DocsToWriteList } from "@/plugins/docs/docsToWrite"
import { DOCS_TO_WRITE_LABELS, isDocsToWriteList } from "@/plugins/docs/docsToWriteList"

/**
 * Cached for 15 minutes across requests and users: the bell runs on every admin page, and
 * GitHub allows an address without a token 60 requests an hour. A failure is cached too
 * (unstable_cache keeps no thrown error), so a rate limit doesn't turn every page load into
 * another request.
 */
const readCached = unstable_cache(
  async (): Promise<{ lists: DocsToWriteList[] } | { error: string }> => {
    try {
      const issues = await siteRepo.openIssues(DOCS_TO_WRITE_LABELS.list)
      return { lists: issues.filter((issue) => isDocsToWriteList(issue.body)) }
    } catch (error) {
      return { error: error instanceof Error ? error.message : String(error) }
    }
  },
  ["docs-to-write-lists"],
  { revalidate: 900 },
)

/** The open "Docs to write" lists in this site's repository, for the bell. */
export async function readDocsToWriteLists(): Promise<DocsToWriteList[]> {
  const read = await readCached()
  if ("error" in read) throw new Error(read.error)
  return read.lists
}
