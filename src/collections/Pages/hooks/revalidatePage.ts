import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, Payload } from "payload"

import { revalidatePath } from "next/cache"

import { purgeEdgeCache } from "@/hooks/purgeEdgeCache"

import { PAGE_LISTING_ROUTES, revalidateForReaders } from "@/hooks/revalidateForReaders"
import type { Page } from "../../../payload-types"
import { readersChange } from "@/utilities/readersCopy"
import { pathsLinkingPolicy } from "../policyPages"
import { sitePageChildren, sitePagePath } from "../sitePages"

interface PageAddress {
  slug?: string | null
  /** A site page's key, which never changes once it's set. */
  key?: Page["key"]
}

/** Where readers see a page: a site page at its route, any other at its slug. */
const pagePath = ({ slug, key }: PageAddress): string =>
  key ? sitePagePath(key) : slug === "home" ? "/" : `/${slug}`

const revalidatePagePath = (page: PageAddress, payload: Payload, why: string) => {
  revalidateForReaders(payload.logger, `page ${page.slug}${why}`, {
    paths: [pagePath(page), ...pathsLinkingPolicy(page.slug)],
    // The later pages of its lists.
    routes: PAGE_LISTING_ROUTES,
    tags: ["pages-sitemap"],
    purgeOnly: ["/sitemap.xml"],
  })
}

export const revalidatePage: CollectionAfterChangeHook<Page> = async (args) => {
  const { doc, req } = args
  if (req.context.disableRevalidate) return doc
  const change = await readersChange(args)
  if (!change) return doc
  const { before, after } = change
  const { key } = doc
  if (after) revalidatePagePath({ ...after, key }, req.payload, "")
  if (before && (!after || pagePath({ ...before, key }) !== pagePath({ ...after, key }))) {
    revalidatePagePath({ ...before, key }, req.payload, after ? " renamed" : " unpublished")
  }
  // A section's page holds its pages' template (each topic's aside, each article's end), so
  // every page under it changes too.
  if (key) {
    for (const route of sitePageChildren(key)) {
      req.payload.logger.info(`Revalidating ${route} (page ${doc.slug} template)`)
      revalidatePath(route, "page")
    }
    purgeEdgeCache(req.payload.logger, `page ${doc.slug} template`)
  }
  return doc
}

export const revalidateDelete: CollectionAfterDeleteHook<Page> = ({
  doc,
  req: { payload, context },
}) => {
  if (!context.disableRevalidate && doc) revalidatePagePath(doc, payload, " deleted")

  return doc
}
