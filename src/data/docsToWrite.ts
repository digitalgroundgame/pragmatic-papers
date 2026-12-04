import { unstable_cache } from "next/cache"

import { siteRepo } from "@/integrations"
import type { DocsToWriteList } from "@/plugins/docs/docsToWrite"
import { DOCS_TO_WRITE_LABELS, isDocsToWriteList } from "@/plugins/docs/docsToWriteList"

/**
 * The open "Docs to write" lists in this site's repository, for the bell. Cached for 15
 * minutes across requests and users: the bell runs on every admin page, and GitHub allows
 * an address without a token 60 requests an hour.
 */
export const readDocsToWriteLists = unstable_cache(
  async (): Promise<DocsToWriteList[]> =>
    (await siteRepo.openIssues(DOCS_TO_WRITE_LABELS.list)).filter((issue) =>
      isDocsToWriteList(issue.body),
    ),
  ["docs-to-write-lists"],
  { revalidate: 900 },
)
