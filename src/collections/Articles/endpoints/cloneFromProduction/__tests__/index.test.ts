// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as Logic from "../logic"

vi.mock("../logic", async (importOriginal) => ({
  ...(await importOriginal<typeof Logic>()),
  cloneArticleFromProduction: vi.fn(),
}))

import type { PayloadRequest } from "payload"

import { cloneFromProductionEndpoint, productionSearchEndpoint } from ".."
import { cloneArticleFromProduction } from "../logic"

const admin = { id: 1, roles: ["admin"] }

function request(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    user: admin,
    query: {},
    json: async () => ({ slug: "housing" }),
    payload: {
      find: vi.fn().mockResolvedValue({ docs: [{ slug: "housing" }] }),
      logger: { error: vi.fn() },
    },
    ...overrides,
  } as unknown as PayloadRequest
}

// What the integration tests can't reach: the production URL check without BUILD_ENV, and the
// stream's timing (tests/integration/cloneFromProduction.test.ts covers the rest).
describe("clone-from-production endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv("BUILD_ENV", undefined)
    vi.stubEnv("SERVER_URL", "http://localhost:8000")
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it.each([
    ["search", productionSearchEndpoint, "https://pragmaticpapers.com"],
    ["clone", cloneFromProductionEndpoint, "https://www.pragmaticpapers.com/"],
  ])(
    "%s is refused on the production URL even without BUILD_ENV",
    async (_, endpoint, serverUrl) => {
      vi.stubEnv("SERVER_URL", serverUrl)
      const res = await endpoint.handler(request())
      expect(res.status).toBe(403)
    },
  )

  it("clone pings while nothing new has been created, so the proxy keeps the response open", async () => {
    vi.useFakeTimers()
    let finish!: (value: Awaited<ReturnType<typeof cloneArticleFromProduction>>) => void
    vi.mocked(cloneArticleFromProduction).mockReturnValue(new Promise((r) => (finish = r)))

    const res = await cloneFromProductionEndpoint.handler(request())
    const reader = res.body!.getReader()
    const next = async () => JSON.parse(new TextDecoder().decode((await reader.read()).value))

    await vi.advanceTimersByTimeAsync(15_000)
    expect(await next()).toEqual({ type: "ping" })

    finish({ id: 9, slug: "housing", title: "Housing", created: {} })
    expect(await next()).toMatchObject({ type: "done", id: 9 })
    expect((await reader.read()).done).toBe(true)
  })

  it("clone runs to completion when the client disconnects midway", async () => {
    let progress!: () => void
    let finish!: () => void
    vi.mocked(cloneArticleFromProduction).mockImplementation(
      (_, __, options) =>
        new Promise((resolve) => {
          progress = () => options?.onProgress?.({ media: 1 })
          finish = () => resolve({ id: 9, slug: "housing", title: "Housing", created: {} })
        }),
    )
    const req = request()

    const res = await cloneFromProductionEndpoint.handler(req)
    await res.body!.cancel()
    progress()
    finish()
    await new Promise((resolve) => setTimeout(resolve, 0))

    // Writing to the closed stream would throw inside the cloner and abandon it halfway.
    expect(req.payload.logger.error).not.toHaveBeenCalled()
  })
})
