import type { Config } from "payload"
import { describe, expect, it } from "vitest"

import { plugins } from "@/plugins"
import { registeredPlugins } from "@/utilities/registerPlugin"

describe("the site's plugins", () => {
  it("all register themselves for System → Plugins, under unique slugs", async () => {
    let config = {
      collections: ["articles", "pages", "volumes", "topics", "interactives", "categories"].map(
        (slug) => ({ slug, fields: [] }),
      ),
      globals: [{ slug: "site-settings", fields: [{ type: "tabs", tabs: [] }] }],
    } as unknown as Config
    for (const plugin of plugins) config = await plugin(config)
    const listed = registeredPlugins(config)

    expect(listed.map((p) => p.slug)).toEqual(plugins.map((p) => p.slug))
    expect(new Set(listed.map((p) => p.slug)).size).toBe(plugins.length)
    expect(listed.map((p) => p.name)).toEqual([
      "Search",
      "Redirects",
      "Nested docs",
      "SEO",
      "Form builder",
      "S3 storage",
      "Help docs",
      "Notifications",
      "Guided tours",
      "SSO",
      "Comments",
      "Achievements",
      "Likes",
      "Invites",
      "Slug redirects",
      "Staff by default",
    ])
    expect(listed.find((p) => p.slug === "plugin-search")?.collections).toEqual(["search"])
    expect(listed.find((p) => p.slug === "docs")?.collections).toEqual(["docs"])
    expect(listed.find((p) => p.slug === "invites")?.collections).toEqual(["invites"])
    expect(listed.find((p) => p.slug === "likes")?.collections).toEqual(["article-likes"])
    expect(listed.find((p) => p.slug === "plugin-seo")?.collections).toEqual([])
    expect(listed.find((p) => p.slug === "achievements")?.collections).toEqual([
      "achievements",
      "awards",
      "articles-read",
    ])
  })
})
