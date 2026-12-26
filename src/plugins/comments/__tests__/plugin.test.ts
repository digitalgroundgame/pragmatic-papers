import type { GroupField, TabsField, CollectionConfig, Config } from "payload"
import { describe, expect, it, vi } from "vitest"

import { commentsPlugin, type CommentsPluginConfig } from ".."

const options: CommentsPluginConfig = {
  currentUser: async () => null,
  baseURL: () => "https://example.com",
  moderators: () => true,
  admins: () => true,
}

const existingHook = () => undefined
const articles: CollectionConfig = {
  slug: "articles",
  fields: [],
  hooks: { beforeDelete: [existingHook] },
}
const users: CollectionConfig = { slug: "users", auth: true, fields: [] }
const pages: CollectionConfig = { slug: "pages", fields: [] }

const apply = (pluginOptions: CommentsPluginConfig, config: Partial<Config> = {}) =>
  commentsPlugin(pluginOptions)({
    collections: [articles, users, pages],
    globals: [{ slug: "site-settings", fields: [{ type: "tabs", tabs: [] }] }],
    ...config,
  } as Config) as Config

const collection = (config: Config, slug: string) =>
  config.collections!.find((c) => c.slug === slug)!
const field = (config: Config, slug: string, name: string) =>
  collection(config, slug).fields.find((f) => "name" in f && f.name === name)

const settingsGroup = (config: Config) =>
  (config.globals![0]!.fields[0] as TabsField).tabs[0]!.fields[0] as GroupField

describe("commentsPlugin", () => {
  it("adds comments, violations and a settings tab only admins read", () => {
    const config = apply(options)

    expect(config.collections!.map(({ slug }) => slug)).toEqual([
      "articles",
      "users",
      "pages",
      "comments",
      "comment-violations",
    ])
    expect(config.globals!.map(({ slug }) => slug)).toEqual(["site-settings"])
    expect(config.globals![0]!.fields[0]).toMatchObject({
      tabs: [{ label: "Comments", fields: [{ name: "comments", type: "group" }] }],
    })
  })

  it("puts comments in Content and violations in System", () => {
    const config = apply(options)

    expect(collection(config, "comments").admin?.group).toBe("Content")
    expect(collection(config, "comment-violations").admin?.group).toBe("System")
  })

  it("moves only the parts whose group it's given", () => {
    const config = apply({ ...options, adminGroups: { violations: "Community" } })

    expect(collection(config, "comments").admin?.group).toBe("Content")
    expect(collection(config, "comment-violations").admin?.group).toBe("Community")
  })

  it("cleans up after an article and an author, after their own hooks", () => {
    const config = apply(options)

    expect(collection(config, "articles").hooks?.beforeDelete).toHaveLength(2)
    expect(collection(config, "articles").hooks?.beforeDelete?.[0]).toBe(existingHook)
    expect(collection(config, "users").hooks?.beforeDelete).toHaveLength(1)
    expect(collection(config, "pages")).toBe(pages)
  })

  it("points comments at the collections it's given", () => {
    const config = apply({ ...options, targetSlug: "pages", authorsSlug: "articles" })

    expect(field(config, "comments", "target")).toMatchObject({ relationTo: "pages" })
    expect(field(config, "comments", "author")).toMatchObject({ relationTo: "articles" })
    expect(field(config, "comment-violations", "author")).toMatchObject({ relationTo: "articles" })
  })

  it("keeps a comment's author optional, so a deleted account can leave its replies", () => {
    expect(field(apply(options), "comments", "author")).not.toHaveProperty("required")
  })

  it("lets nobody create a comment through Payload, and admins alone see and change the settings", async () => {
    const isAdmin = vi.fn(() => false)
    const config = apply({ ...options, admins: isAdmin, moderators: () => true })
    const { access } = settingsGroup(config)

    expect(collection(config, "comments").access?.create?.({} as never)).toBe(false)
    for (const answer of [false, true]) {
      isAdmin.mockReturnValue(answer)
      expect(await access!.read!({ req: {} } as never)).toBe(answer)
      expect(await access!.update!({ req: {} } as never)).toBe(answer)
    }
  })

  it("adds a verified-email switch to the settings, off by default", () => {
    const { fields } = settingsGroup(apply(options))
    expect(fields.find((f) => "name" in f && f.name === "requireVerifiedEmail")).toMatchObject({
      type: "checkbox",
      defaultValue: false,
    })
  })

  it("serves the thread and count endpoints, and none when disabled", () => {
    const endpoints = (config: Config) =>
      (collection(config, "comments").endpoints || []).map(
        ({ method, path }) => `${method} ${path}`,
      )

    expect(endpoints(apply(options))).toEqual([
      "get /thread/:id",
      "post /thread/:id",
      "get /count/:id",
    ])

    const disabled = apply({ ...options, disabled: true })
    expect(endpoints(disabled)).toEqual([])
    expect(disabled.collections!.map(({ slug }) => slug)).toContain("comment-violations")
  })
})
