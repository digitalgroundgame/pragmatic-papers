import { describe, expect, it, vi } from "vitest"

import { blockGravatar } from "../setup/blockGravatar"

describe("blockGravatar", () => {
  it("answers gravatar.com itself and passes everything else on", async () => {
    const next = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response("ok"))
    const fetch = blockGravatar(next as typeof globalThis.fetch)

    expect((await fetch("https://www.gravatar.com/avatar/abc", { method: "HEAD" })).status).toBe(
      404,
    )
    expect((await fetch(new Request("https://gravatar.com/avatar/abc"))).status).toBe(404)
    expect(next).not.toHaveBeenCalled()

    expect(await (await fetch("https://example.com/")).text()).toBe("ok")
    expect(next).toHaveBeenCalledTimes(1)
  })

  it("is installed for every integration test", async () => {
    expect((await fetch("https://www.gravatar.com/avatar/abc")).status).toBe(404)
  })
})
