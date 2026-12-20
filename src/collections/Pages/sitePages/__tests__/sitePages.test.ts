import type { FieldAccess, PayloadRequest, RowField, TextField } from "payload"
import { slugField } from "payload"
import { describe, expect, it } from "vitest"

import type { User } from "@/payload-types"

import {
  deletePageAccess,
  hasOwnAside,
  hasTemplate,
  keepSitePageAddress,
  lockSitePageSlug,
  sitePageChildren,
  sitePageKeyField,
  sitePagePath,
} from ".."

const req = (roles: User["roles"] | null) =>
  ({ user: roles ? ({ id: 1, roles } as unknown as User) : null }) as unknown as PayloadRequest

const updateOf = (row: RowField, name: string) => {
  const field = row.fields.find((f) => "name" in f && f.name === name) as TextField
  return field.access?.update as FieldAccess
}

const canUpdate = (access: FieldAccess, doc: Record<string, unknown>) =>
  access({ req: req(["admin"]), doc } as Parameters<FieldAccess>[0])

describe("site pages", () => {
  it("lets admins delete any page but a site page, and nobody else delete pages", () => {
    expect(deletePageAccess({ req: req(["admin"]) })).toEqual({ key: { exists: false } })
    expect(deletePageAccess({ req: req(["editor"]) })).toBe(false)
    expect(deletePageAccess({ req: req(null) })).toBe(false)
  })

  it("fixes a site page's slug, and the box that would regenerate it", () => {
    const row = lockSitePageSlug(slugField())
    for (const name of ["slug", "generateSlug"]) {
      const update = updateOf(row, name)
      expect(canUpdate(update, { key: "topics", slug: "topics" }), name).toBe(false)
      expect(canUpdate(update, { key: null, slug: "about" }), name).toBe(true)
    }
  })

  it("keeps the key out of anyone's hands: only a deploy, past access, sets it", () => {
    const access = (sitePageKeyField as TextField).access!
    const args = { req: req(["admin"]) } as Parameters<FieldAccess>[0]
    expect(access.create!(args)).toBe(false)
    expect(access.update!(args)).toBe(false)
  })

  it("serves a site page at its route, not at a path worked out from the page", () => {
    expect(sitePagePath("topics")).toBe("/topics")
    expect(sitePagePath("articles")).toBe("/articles")
  })

  it("gives each section's page a template for the pages under it", () => {
    expect(hasTemplate("topics")).toBe(true)
    expect(hasTemplate("articles")).toBe(true)
    expect(hasTemplate(null)).toBe(false)
    expect(sitePageChildren("topics")).toEqual([
      "/(frontend)/topics/[slug]",
      "/(frontend)/topics/[slug]/page/[page]",
    ])
    expect(sitePageChildren("articles")).toEqual(["/(frontend)/articles/[slug]"])
  })

  it("offers an aside of its own only where the route draws one", () => {
    // /topics lists the topics beside it; /articles is drawn like any other page.
    expect(hasOwnAside("topics")).toBe(true)
    expect(hasOwnAside("articles")).toBe(false)
    expect(hasOwnAside(undefined)).toBe(false)
  })

  it("keeps a site page's slug, slug box and parent, whatever a save sends", () => {
    const keep = (data: Record<string, unknown>, originalDoc?: Record<string, unknown>) =>
      keepSitePageAddress({ data, originalDoc } as Parameters<typeof keepSitePageAddress>[0])
    const original = { key: "topics", slug: "topics", generateSlug: false, parent: null }

    expect(
      keep({ title: "All topics", slug: "all-topics", generateSlug: true, parent: 4 }, original),
    ).toEqual({ title: "All topics", slug: "topics", generateSlug: false, parent: null })
    // A parent field the collection doesn't have yet is left out rather than invented.
    expect(keep({ slug: "x", parent: 4 }, { key: "topics", slug: "topics" })).toEqual({
      slug: "topics",
    })
    // Any other page moves freely.
    expect(keep({ slug: "about-us", parent: 4 }, { key: null, slug: "about" })).toEqual({
      slug: "about-us",
      parent: 4,
    })
    expect(keep({ slug: "new" })).toEqual({ slug: "new" })
  })
})
