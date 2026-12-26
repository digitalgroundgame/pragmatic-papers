import type { Config } from "payload"
import { describe, expect, it } from "vitest"

import { featureTabs } from "../featureTabs"

const config = {
  collections: [
    { slug: "comments", admin: { group: "Content", useAsTitle: "body" }, fields: [] },
    {
      slug: "comment-violations",
      admin: { group: "System", components: { beforeList: ["@/Existing"] } },
      fields: [],
    },
    { slug: "pages", fields: [] },
  ],
} as unknown as Config

const tabs = {
  path: "@/components/AdminFeatureTabs#AdminFeatureTabs",
  serverProps: { feature: ["comments", "comment-violations"] },
}

describe("featureTabs", () => {
  it("keeps the first collection's entry, takes the rest off the menu, and tabs them all", async () => {
    const { collections } = await featureTabs([["comments", "comment-violations"]])(config)

    expect(collections![0]!.admin).toEqual({
      group: "Content",
      useAsTitle: "body",
      components: { beforeList: [tabs] },
    })
    expect(collections![1]!.admin).toEqual({
      group: false,
      components: { beforeList: [tabs, "@/Existing"] },
    })
    expect(collections![2]).toBe(config.collections![2])
  })

  it("names a collection that isn't there", () => {
    expect(() => featureTabs([["comments", "likes" as "comments"]])(config)).toThrow('"likes"')
  })
})
