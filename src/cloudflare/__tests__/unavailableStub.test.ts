import { describe, expect, it } from "vitest"

import sharp, { Agent, BetaAnalyticsDataClient, fetch, LottieLight } from "../stubs/unavailable"

const missing = (name: string) => `${name} isn't available in the Cloudflare Worker build`

describe("Worker stubs", () => {
  it("throws when a stubbed package is called", () => {
    expect(() => sharp()).toThrow(missing("sharp"))
    expect(() => new BetaAnalyticsDataClient()).toThrow(missing("@google-analytics/data"))
    expect(() => fetch()).toThrow(missing("undici"))
    expect(() => LottieLight()).toThrow(missing("lottie-react"))
  })

  it("lets undici's Agent be built, since Payload builds one when it loads", () => {
    expect(new Agent()).toBeInstanceOf(Agent)
  })
})
