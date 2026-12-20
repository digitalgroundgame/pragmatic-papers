import { readFileSync } from "node:fs"
import path from "node:path"

import type { Access, CollectionConfig, Config, Payload, PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"
import { interactivesOptions } from "@/plugins/interactivesOptions"
import { registeredPlugins } from "@/utilities/registerPlugin"

import { interactivesPlugin } from ".."

const collection = (slug: string) => ({ slug, fields: [] }) as CollectionConfig

const host = (): Config =>
  ({
    collections: [collection("articles"), collection("pages"), collection("users")],
    jobs: { tasks: [{ slug: "updateRecommendations", handler: async () => ({ output: {} }) }] },
  }) as unknown as Config

const install = (options: Partial<typeof interactivesOptions> = {}): Config =>
  interactivesPlugin({ ...interactivesOptions, ...options })(host()) as Config

const slugs = (config: Config) => config.collections?.map((c) => c.slug)

const find = (config: Config, slug: string): CollectionConfig =>
  config.collections!.find((c) => c.slug === slug)!

describe("interactivesPlugin", () => {
  it("adds Interactives and Snapshots after the collection it's told to follow", () => {
    expect(slugs(install())).toEqual([
      "articles",
      "pages",
      "interactives",
      "interactive-snapshots",
      "users",
    ])
  })

  it("adds them last when told nothing, or told a collection the site doesn't have", () => {
    const last = ["articles", "pages", "users", "interactives", "interactive-snapshots"]
    expect(slugs(install({ after: undefined }))).toEqual(last)
    expect(slugs(install({ after: "volumes" }))).toEqual(last)
  })

  it("adds the daily sync after the site's own tasks", () => {
    const tasks = install().jobs?.tasks?.map((task) => task.slug)
    expect(tasks).toEqual(["updateRecommendations", "syncInteractiveData"])
  })

  it("runs the site's hooks on an interactive after its own", () => {
    const stamp = vi.fn()
    const config = install({ interactiveBeforeChange: [stamp] })
    const beforeChange = find(config, "interactives").hooks?.beforeChange ?? []
    expect(beforeChange).toHaveLength(2)
    expect(beforeChange.at(-1)).toBe(stamp)
  })

  it("puts each source through the site's link field", () => {
    const sourceLinkField = { name: "link", type: "text" } as const
    const config = install({ sourceLinkField })
    const fields = JSON.stringify(find(config, "interactives").fields)
    expect(fields).toContain(JSON.stringify(sourceLinkField))
  })

  it("lists itself on System → Plugins with its collections and where its switch is", () => {
    const config = install()
    expect(registeredPlugins(config)).toEqual([
      expect.objectContaining({
        slug: "interactives",
        name: "Interactives",
        enabled: interactivesOptions.enabled,
        switchedIn: "System → Settings (Interactive pages)",
        collections: ["interactives", "interactive-snapshots"],
      }),
    ])
  })
})

describe("its admin components", () => {
  it("are in the admin's import map, by the paths the collections name", () => {
    const importMap = readFileSync(
      path.resolve(import.meta.dirname, "../../../app/(payload)/admin/importMap.js"),
      "utf-8",
    )
    const paths = JSON.stringify(install().collections).match(
      /@\/plugins\/interactives\/[^"]+#\w+/g,
    )
    expect(paths).toEqual([
      "@/plugins/interactives/exports/client#SyncNowButton",
      "@/plugins/interactives/exports/client#WhipCountDataField",
    ])
    for (const component of paths ?? []) expect(importMap).toContain(`"${component}":`)
  })
})

describe("the site's options", () => {
  const payloadWith = (settings: unknown) =>
    ({ findGlobal: vi.fn(async () => settings) }) as unknown as Payload

  it("is on only while the interactives experiment is ticked in Settings", async () => {
    const enabled = interactivesOptions.enabled as (payload: Payload) => Promise<boolean>
    await expect(enabled(payloadWith({ experiments: { interactives: true } }))).resolves.toBe(true)
    await expect(enabled(payloadWith({ experiments: { interactives: false } }))).resolves.toBe(
      false,
    )
    await expect(enabled(payloadWith({}))).resolves.toBe(false)
  })
})

describe("who may do what", () => {
  const config = install()
  const user = (role: string | null) =>
    (role ? { id: 1, roles: [role] } : null) as unknown as User | null
  const ask = (access: Access | undefined, role: string | null) =>
    access!({ req: { user: user(role) } as unknown as PayloadRequest })

  // admin and chief-editor are admins; editors edit; the rest read.
  const roles: [string | null, boolean, boolean][] = [
    ["admin", true, true],
    ["chief-editor", true, true],
    ["editor", true, false],
    ["writer", false, false],
    ["narrator", false, false],
    ["member", false, false],
    [null, false, false],
  ]

  it.each(roles)("%s: creates, edits and deletes interactives only as an editor", (role, edits) => {
    const { access } = find(config, "interactives")
    expect(ask(access?.create, role)).toBe(edits)
    expect(ask(access?.update, role)).toBe(edits)
    expect(ask(access?.delete, role)).toBe(edits)
  })

  it.each(roles)(
    "%s: publishes snapshots only as an editor, deletes them only as an admin",
    (role, edits, deletes) => {
      const { access } = find(config, "interactive-snapshots")
      expect(ask(access?.update, role)).toBe(edits)
      expect(ask(access?.delete, role)).toBe(deletes)
    },
  )

  it("reads both through the site's read access", () => {
    expect(find(config, "interactives").access?.read).toBe(interactivesOptions.readAccess)
    expect(find(config, "interactive-snapshots").access?.read).toBe(interactivesOptions.readAccess)
  })

  it.each(roles)("%s: runs the sync now only as an editor", async (role, edits) => {
    const endpoint = find(config, "interactive-snapshots").endpoints
    const sync = Array.isArray(endpoint) ? endpoint.find((e) => e.path === "/sync") : undefined
    const queue = vi.fn(async () => ({ id: 9 }))
    const run = vi.fn(async () => ({}))
    const response = await sync!.handler({
      user: user(role),
      url: "http://localhost/api/interactive-snapshots/sync",
      payload: { jobs: { queue, run } },
    } as unknown as PayloadRequest)
    expect(response.status).toBe(edits ? 200 : 401)
    expect(queue).toHaveBeenCalledTimes(edits ? 1 : 0)
  })
})
