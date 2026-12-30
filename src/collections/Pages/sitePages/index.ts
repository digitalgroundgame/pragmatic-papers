import type { Access, CollectionBeforeChangeHook, Field, RowField, Where } from "payload"

import { isAdmin } from "@/access/roles"

/**
 * Pages a route of the site's own reads: the route lists something only code can (every topic,
 * search results) and takes its title, introduction and aside from this page, the way `/`
 * reads the `home` page. None can be deleted. Each is a starter page (`STARTER_PAGES`) a deploy
 * creates once as a draft, carrying its key; a site that already had a page at `/articles` keeps
 * it, keyed by the migration that added keys.
 *
 * The route finds the page by its key, and the page's address is the route's `path` here, not
 * one worked out from the page: today a page's path is its slug, but nested pages (Payload 4's
 * `hierarchy`) build it from the titles of the page and its parents. So a site page's address
 * survives either way, and `keepSitePageAddress` holds its slug and parent where they are.
 */
export const SITE_PAGES = [
  {
    label: "Topics (/topics)",
    value: "topics",
    path: "/topics",
    children: ["/(frontend)/topics/[slug]", "/(frontend)/topics/[slug]/page/[page]"],
    // Its route draws the page's own aside beside the list of topics.
    aside: true,
    // Its Template tab holds the aside every topic page shows.
    template: true,
  },
  {
    label: "Articles (/articles)",
    value: "articles",
    path: "/articles",
    children: ["/(frontend)/articles/[slug]"],
    aside: false,
    // Its Template tab holds the aside at the end of every article.
    template: true,
  },
] as const satisfies readonly {
  label: string
  value: string
  path: string
  /** The routes of the pages under it, which read its template, as `revalidatePath` takes them. */
  children: readonly string[]
  aside: boolean
  template: boolean
}[]

export type SitePageKey = (typeof SITE_PAGES)[number]["value"]

const sitePage = (key: unknown) => SITE_PAGES.find(({ value }) => value === key)

/** The route a site page is served at. */
export const sitePagePath = (key: SitePageKey): string => sitePage(key)!.path

/** Whether a page's route draws an aside beside it: a site page whose route has one. */
export const hasOwnAside = (key: unknown): boolean => sitePage(key)?.aside ?? false

/** The routes of the pages under a site page, which its template reaches. */
export const sitePageChildren = (key: SitePageKey): readonly string[] => sitePage(key)!.children

/** Whether a site page holds a template for the pages under it (each topic, each article). */
export const hasTemplate = (key: unknown): boolean => sitePage(key)?.template ?? false

/**
 * The fields that place a page in the site's address space: its slug, the box that has
 * Payload regenerate the slug from the title, and its parent once pages nest.
 */
export const ADDRESS_FIELDS = ["slug", "generateSlug", "parent"] as const

/** The read-only key a site page carries, in the sidebar, shown only on those pages. */
export const sitePageKeyField: Field = {
  name: "key",
  label: "Site page",
  type: "select",
  options: [...SITE_PAGES],
  unique: true,
  // Only a deploy sets it (overrideAccess), when it creates the starter page.
  access: { create: () => false, update: () => false },
  admin: {
    position: "sidebar",
    readOnly: true,
    condition: (data) => Boolean(data?.key),
    description:
      "A page of the site's own: a route finds it by this key, so its address is fixed and it can't be deleted.",
  },
}

/**
 * A site page's address fields are read-only in the admin once it carries a key: the slug and
 * the box that has Payload regenerate it from the title.
 */
export function lockSitePageSlug(row: RowField): RowField {
  return {
    ...row,
    fields: row.fields.map((field) =>
      (field.type === "text" && field.name === "slug") ||
      (field.type === "checkbox" && field.name === "generateSlug")
        ? { ...field, access: { ...field.access, update: ({ doc }) => !doc?.key } }
        : field,
    ),
  }
}

/**
 * Keeps a site page where its route is, whatever a save sends: its slug, slug box and parent
 * stay as they were. Field access already hides them from editors; this also covers a parent
 * field a plugin or Payload's `hierarchy` adds later, which this module doesn't declare.
 */
export const keepSitePageAddress: CollectionBeforeChangeHook = ({ data, originalDoc }) => {
  if (!originalDoc?.key) return data
  for (const name of ADDRESS_FIELDS) {
    if (name in originalDoc) data[name] = originalDoc[name]
    else delete data[name]
  }
  return data
}

/** Admins delete pages, but never a site page. */
export const deletePageAccess: Access = ({ req: { user } }): boolean | Where =>
  isAdmin(user) ? { key: { exists: false } } : false
