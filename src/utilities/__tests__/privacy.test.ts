import { type Config, definePlugin } from "payload"
import { describe, expect, it } from "vitest"

import { declaredPrivacy, declarePrivacy } from "../privacy"
import { registerPlugin } from "../registerPlugin"

const votes = {
  readers: [
    {
      data: "Your votes",
      purpose: "Which option you chose.",
      stored: "Kept in our database.",
      kept: "Until the poll closes.",
      control: "Vote again to change it.",
    },
  ],
}

describe("declaredPrivacy", () => {
  it("collects declarations from our plugins and ones made with Payload's definePlugin", async () => {
    const enabled = async () => false
    const ours = registerPlugin({
      slug: "tours",
      manifest: { name: "Tours", source: "", description: "", privacy: votes },
      plugin: ({ config }) => config,
    })({ enabled })
    const plain = definePlugin({
      slug: "polls",
      plugin: ({ config }) =>
        declarePrivacy(config, { slug: "polls", name: "Polls", privacy: votes }),
    })()

    const config = await plain(await ours({ custom: { other: 1 } } as unknown as Config))

    expect(declaredPrivacy(config)).toEqual([
      { slug: "tours", name: "Tours", privacy: votes, enabled },
      { slug: "polls", name: "Polls", privacy: votes },
    ])
    expect(config.custom?.other).toBe(1)
  })

  it("skips a plugin whose manifest leaves privacy out", async () => {
    const quiet = registerPlugin({
      slug: "tours",
      manifest: { name: "Tours", source: "", description: "" },
      plugin: ({ config }) => config,
    })()
    expect(declaredPrivacy(await quiet({} as Config))).toEqual([])
  })

  it("is empty for a config nothing declared on", () => {
    expect(declaredPrivacy({})).toEqual([])
    expect(declaredPrivacy({ custom: { privacy: "nope" } })).toEqual([])
  })
})
