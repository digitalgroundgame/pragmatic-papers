// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"

import { goToRedirect } from "../components/goToRedirect"

const assign = vi.fn()

function answer(response: { ok?: boolean; body?: unknown } | Error): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      if (response instanceof Error) throw response
      return {
        ok: response.ok ?? true,
        json: async () => {
          if (response.body === undefined) throw new SyntaxError("no body")
          return response.body
        },
      }
    }),
  )
}

vi.stubGlobal("location", { assign })

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  vi.stubGlobal("location", { assign })
})

describe("goToRedirect", () => {
  it("posts and goes where the answer says", async () => {
    answer({ body: { url: "https://provider.example/auth" } })

    await expect(goToRedirect("/api/auth-links/google", { credentials: "include" })).resolves.toBe(
      true,
    )
    expect(fetch).toHaveBeenCalledWith("/api/auth-links/google", {
      method: "POST",
      credentials: "include",
    })
    expect(assign).toHaveBeenCalledWith("https://provider.example/auth")
  })

  it("stays put when the request fails, is refused, or names nowhere", async () => {
    for (const response of [
      new TypeError("offline"),
      { ok: false, body: { url: "https://provider.example/auth" } },
      { body: {} },
      { body: undefined },
    ]) {
      answer(response)
      await expect(goToRedirect("/api/auth/sign-in/social", {})).resolves.toBe(false)
    }
    expect(assign).not.toHaveBeenCalled()
  })
})
