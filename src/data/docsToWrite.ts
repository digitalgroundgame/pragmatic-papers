import { unstable_cache } from "next/cache"

import { siteRepo } from "@/integrations"
import type { DocsToWriteList } from "@/plugins/docs/docsToWrite"

/** The label `.github/workflows/docs-to-write.yml` gives its lists. */
const LABEL = "docs to write"
/** Each list carries this in its body; anything else with the label isn't one. */
const LIST_MARKER = "<!-- docs-to-write:after="

/**
 * The open "Docs to write" lists in this site's repository, for the bell. Cached for 15
 * minutes across requests and users: the bell runs on every admin page, and GitHub allows
 * an address without a token 60 requests an hour.
 */
export const readDocsToWriteLists = unstable_cache(
  async (): Promise<DocsToWriteList[]> =>
    (await siteRepo.openIssues(LABEL)).filter((issue) => issue.body.includes(LIST_MARKER)),
  ["docs-to-write-lists"],
  { revalidate: 900 },
)
