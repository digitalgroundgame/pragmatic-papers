import type { Payload, RequiredDataFromCollectionSlug } from "payload"

import type { Page } from "@/payload-types"
import { seedOnce } from "@/utilities/seedOnce"

import { articlesPage } from "./articles"
import { privacyPolicyPage } from "./privacyPolicy"
import { topicsPage } from "./topics"

type PageData = RequiredDataFromCollectionSlug<"pages">

/**
 * Pages a release ships a first version of. A deploy creates each one once per site, as a
 * draft, and never touches it again: an editor reviews and publishes the page, and it's theirs
 * to change from then on, or delete, unless it's a site page (`SITE_PAGES`), which can't be.
 */
export const STARTER_PAGES: readonly PageData[] = [topicsPage, articlesPage]

/** Makes a page whose first draft depends on the site, such as which plugins are on. */
type PageBuilder = (payload: Payload) => Promise<PageData>

export interface SeedPageOptions {
  /** A deploy's pages are drafts, for an editor to publish; the local seed's are published. */
  status: "draft" | "published"
  /**
   * What happens to a page already at the slug. A deploy `keep`s it: the site's own page wins,
   * and the slug is remembered (`seedOnce`), so an editor's deletion sticks. The local seed,
   * which has just emptied the database, `replace`s whatever a failed cleanup left behind.
   */
  existing: "keep" | "replace"
  context?: Record<string, unknown>
}

/**
 * Creates one page from its definition: the one way pages are made outside the admin, for a
 * deploy's starter pages and for every page the local seed makes. Returns the page it created
 * or replaced, or null when it left the site's own alone.
 */
export async function seedPage(
  payload: Payload,
  page: PageData,
  options: SeedPageOptions & { existing: "replace" },
): Promise<Page>
export async function seedPage(
  payload: Payload,
  page: PageData,
  options: SeedPageOptions,
): Promise<Page | null>
export async function seedPage(
  payload: Payload,
  page: PageData,
  { status, existing, context }: SeedPageOptions,
): Promise<Page | null> {
  const data: PageData = {
    ...page,
    _status: status,
    ...(status === "published" && { publishedAt: page.publishedAt ?? new Date().toISOString() }),
  }
  const create = () =>
    payload.create({
      collection: "pages",
      data,
      draft: status === "draft",
      overrideAccess: true,
      context,
    })

  if (existing === "replace") {
    const {
      docs: [current],
    } = await payload.find({
      collection: "pages",
      where: { slug: { equals: page.slug } },
      limit: 1,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    })
    if (!current) return create()
    payload.logger.warn({ slug: page.slug, id: current.id }, "Replacing a page left at its slug")
    return payload.update({
      collection: "pages",
      id: current.id,
      data,
      overrideAccess: true,
      context,
    })
  }

  let created: Page | null = null
  await seedOnce(payload, "pages", page.slug, {
    exists: async () => {
      const { totalDocs } = await payload.count({
        collection: "pages",
        where: { slug: { equals: page.slug } },
        overrideAccess: true,
      })
      return totalDocs > 0
    },
    create: async () => {
      created = await create()
    },
  })
  return created
}

/**
 * Creates each starter page this site has never had, as an unpublished draft (`seedPage`). A
 * site that already has a page at its slug keeps it, and a page an editor deletes stays
 * deleted. Run once per deploy by `/next/revalidate-all`. Never throws: a page it can't create
 * is logged, and the next deploy tries again.
 */
export async function createMissingStarterPages(
  payload: Payload,
  pages: readonly (PageData | PageBuilder)[] = [...STARTER_PAGES, privacyPolicyPage],
): Promise<string[]> {
  const created: string[] = []
  for (const entry of pages) {
    try {
      const page = typeof entry === "function" ? await entry(payload) : entry
      const made = await seedPage(payload, page, {
        status: "draft",
        existing: "keep",
        // A draft changes nothing readers see.
        context: { disableRevalidate: true },
      })
      if (made) created.push(page.slug)
    } catch (err) {
      const slug = typeof entry === "function" ? entry.name : entry.slug
      payload.logger.error({ err, slug }, "Creating a starter page failed")
    }
  }
  if (created.length) payload.logger.info({ created }, "Created starter pages as drafts")
  return created
}
