import type { CollectionAfterChangeHook, CollectionAfterDeleteHook } from "payload"

import { revalidateForReaders } from "@/hooks/revalidateForReaders"
import type { Doc } from "@/payload-types"
import { readersChange } from "@/utilities/readersCopy"

import { DOCS_PATH, WHATS_NEW_PATH } from "./sections"

/** The cache tag on every published-docs read: the /docs pages and the help bell. */
export const DOCS_CACHE_TAG = "docs"

/** The docs pages, as Next keeps them: the two with a path of their own, and every doc's route. */
export const DOCS_PAGES = {
  paths: [DOCS_PATH, WHATS_NEW_PATH],
  routes: ["/(frontend)/docs/[...path]"],
} as const

/**
 * Revalidates every docs page and the `docs` tag, and the Worker purges every page under /docs
 * (purging `/docs` takes them all): each page's sidebar and Previous and Next links read every
 * published doc, and moving or renaming one changes the address of every doc under it.
 */
export const revalidateDocs = (
  logger: Parameters<typeof revalidateForReaders>[0],
  reason: string,
): void => {
  revalidateForReaders(logger, reason, { ...DOCS_PAGES, tags: [DOCS_CACHE_TAG] })
}

export const revalidateDoc: CollectionAfterChangeHook<Doc> = async (args) => {
  const { doc, req } = args
  if (req.context.disableRevalidate) return doc
  if (!(await readersChange(args))) return doc
  revalidateDocs(req.payload.logger, `doc ${doc.slug}`)
  return doc
}

export const revalidateDocDelete: CollectionAfterDeleteHook<Doc> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate) revalidateDocs(payload.logger, `doc ${doc?.slug} deleted`)
  return doc
}
