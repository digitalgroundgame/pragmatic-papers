import { afterEach, describe, expect, it, vi } from "vitest"

const { BetaAnalyticsDataClient } = vi.hoisted(() => ({ BetaAnalyticsDataClient: vi.fn() }))
vi.mock("@google-analytics/data", () => ({ BetaAnalyticsDataClient }))

import { updateRecommendationsTask } from "../index"

function run() {
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  const payload = { logger, find: vi.fn(), updateGlobal: vi.fn() }
  const handler = updateRecommendationsTask.handler as (args: unknown) => Promise<unknown>
  return { logger, payload, result: handler({ req: { payload } }) }
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("updateRecommendationsTask", () => {
  it("skips in production when Google Analytics isn't configured", async () => {
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("GA4_PROPERTY_ID", "")
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "")
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY", "")

    const { logger, payload, result } = run()

    await expect(result).resolves.toEqual({ output: { count: 0 } })
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("GA4_PROPERTY_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL"),
    )
    expect(BetaAnalyticsDataClient).not.toHaveBeenCalled()
    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.updateGlobal).not.toHaveBeenCalled()
  })
})
