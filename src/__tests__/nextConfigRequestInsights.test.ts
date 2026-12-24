// @vitest-environment node
import { expect, it } from "vitest"

import nextConfig from "../../next.config"

it("records each request's timeline for the dev overlay and `next experimental-request-insights`", () => {
  expect(nextConfig.experimental?.requestInsights).toBe(true)
})
