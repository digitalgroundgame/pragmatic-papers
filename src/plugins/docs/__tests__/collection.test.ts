import { nestedDocsPlugin } from "@payloadcms/plugin-nested-docs"
import type { Access, Config, Field, PayloadRequest, TextField, UIField } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Docs } from "../collection"
import { editorUnlessPublishedSync } from "../ownership"

const update = Docs.access!.update as Access
const req = (roles?: string[]) =>
  ({ user: roles ? { id: 1, collection: "users", roles } : null }) as unknown as PayloadRequest

afterEach(() => vi.unstubAllEnvs())

describe("Docs access: update", () => {
  it("refuses anyone below editor", () => {
    expect(update({ req: req() })).toBe(false)
    expect(update({ req: req(["writer"]) })).toBe(false)
  })

  it("lets editors change the docs people write, not synced ones", () => {
    expect(update({ req: req(["editor"]) })).toEqual({
      or: [{ syncedFromRepo: { equals: false } }, { syncedFromRepo: { exists: false } }],
    })
  })

  it("also lets editors delete the synced docs the repo dropped", () => {
    expect(Docs.access!.delete).toBe(editorUnlessPublishedSync)
  })
})

describe("Docs fields: take-over note", () => {
  const field = Docs.fields.find((f) => "name" in f && f.name === "syncNote") as UIField
  const condition = field.admin!.condition!

  it("shows only on a synced doc", () => {
    const args = {} as Parameters<typeof condition>[2]
    expect(condition({ syncedFromRepo: true }, {}, args)).toBe(true)
    expect(condition({ syncedFromRepo: false }, {}, args)).toBe(false)
  })
})

describe("Docs fields: repo updates", () => {
  const field = Docs.fields.find((f) => "name" in f && f.name === "repoChanges") as UIField
  const condition = field.admin!.condition!

  it("shows only on a saved doc a person writes", () => {
    const args = {} as Parameters<typeof condition>[2]
    expect(condition({ id: 3, syncedFromRepo: false }, {}, args)).toBe(true)
    expect(condition({ id: 3, syncedFromRepo: true }, {}, args)).toBe(false)
    expect(condition({ syncedFromRepo: false }, {}, args)).toBe(false)
  })
})

describe("Docs fields: tour", () => {
  const field = Docs.fields.find((f) => "name" in f && f.name === "tour") as TextField
  const validate = (value: string | null | undefined) =>
    (field.validate as unknown as (value: string | null | undefined) => true | string)(value)

  it("takes no tour, or one that exists", () => {
    expect(validate(undefined)).toBe(true)
    expect(validate("")).toBe(true)
    expect(validate("articles")).toBe(true)
  })

  it("refuses a name that isn't a tour, inherited ones included", () => {
    expect(validate("nope")).toBe('No tour is called "nope".')
    expect(validate("toString")).toBe('No tour is called "toString".')
  })

  it("lists the tours an editor can name", () => {
    expect(field.admin!.description).toContain("One of: articles.")
  })
})

describe("Docs admin: preview", () => {
  it.each(["author", "syncedFromRepo", "writtenBy", "sourceHash"])(
    "locks %s against updates",
    (name) => {
      const field = Docs.fields.find((f) => "name" in f && f.name === name) as {
        access?: { update?: () => boolean }
      }
      expect(field.access?.update?.()).toBe(false)
    },
  )

  it("previews a doc at /docs/<slug>", () => {
    const previewReq = { headers: new Headers() } as unknown as PayloadRequest
    const preview = Docs.admin!.preview!(
      { slug: "experiments" },
      {
        req: previewReq,
        locale: "",
        token: null,
      },
    )
    const live = Docs.admin!.livePreview!.url as (args: unknown) => string | null
    for (const url of [preview, live({ data: { slug: "experiments" }, req: previewReq })]) {
      expect(String(url)).toContain("slug=experiments")
      expect(String(url)).toContain(encodeURIComponent("/docs/experiments"))
    }
  })
})

describe("Docs admin: layout", () => {
  // The collection as the docs plugin installs it, with the nested docs plugin's fields.
  const { collections } = nestedDocsPlugin({ collections: ["docs"] })({
    collections: [Docs],
  } as Config) as Config
  const installed = collections!.find((collection) => collection.slug === "docs")!

  // The visible fields in the sidebar, in order. A row (the slug's) goes there whole.
  const sidebar = (fields: Field[], inSidebar = false): string[] =>
    fields.flatMap((field) => {
      const here = inSidebar || field.admin?.position === "sidebar"
      if (field.type === "row") return sidebar(field.fields, here)
      return "name" in field &&
        here &&
        !(field.admin && "hidden" in field.admin && field.admin.hidden)
        ? [field.name]
        : []
    })

  it("orders the sidebar from the hero down to the tour", () => {
    expect(sidebar(installed.fields)).toEqual([
      "syncNote",
      "repoChanges",
      "heroImage",
      "publishedAt",
      "revisedAt",
      "slug",
      "parent",
      "audience",
      "showTableOfContents",
      "tour",
      "author",
    ])
  })

  it("keeps one parent field, with the nested docs plugin's filter", () => {
    const parents = installed.fields.filter(
      (field: Field) => "name" in field && field.name === "parent",
    )
    expect(parents).toHaveLength(1)
    expect(parents[0]).toHaveProperty("filterOptions")
  })

  it("lists docs by title, sidebar title, parent, author, update and status", () => {
    expect(Docs.admin!.defaultColumns).toEqual([
      "title",
      "navTitle",
      "parent",
      "author",
      "updatedAt",
      "_status",
    ])
  })
})
