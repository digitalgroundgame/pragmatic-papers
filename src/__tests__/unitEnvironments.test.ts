import { globSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("a .ts unit test", () => {
  it("runs in plain Node, without a document", () => {
    expect(typeof document).toBe("undefined")
    expect(typeof window).toBe("undefined")
  })

  it("still has the mocks vitest.setup.ts registers", async () => {
    const { LazyAnimatedLogo } = await import("@/components/Logo/AnimatedLogo.lazy")
    const { AnimatedLogo } = await import("@/components/Logo/AnimatedLogo")
    expect(LazyAnimatedLogo).toBe(AnimatedLogo)
  })
})

// Tests of the build config, which reads files beside it through `import.meta.url`: the
// browser transform turns that into a page URL. None of them loads a client component.
const SERVER_TRANSFORM = [
  "src/__tests__/nextConfigHeaders.test.ts",
  "src/__tests__/nextConfigImages.test.ts",
  "src/__tests__/nextConfigRedirects.test.ts",
  "src/__tests__/nextConfigRequestInsights.test.ts",
  "src/__tests__/nextConfigServerActions.test.ts",
  "src/__tests__/nextConfigTracing.test.ts",
  "src/cloudflare/__tests__/withCloudflare.test.ts",
]

describe("the unit tests' environments", () => {
  // Vitest's own `node` environment transforms imports for the server, where the React
  // Compiler leaves client components as written. Coverage would then list such a component
  // twice, and CI's two halves would no longer add up to one run.
  it("include Vitest's own node environment only for the build config's tests", () => {
    const switched = globSync("src/**/__tests__/**/*.test.{ts,tsx}").filter((file) =>
      /^\/\/ @vitest-environment node\s*$/m.test(readFileSync(file, "utf-8")),
    )
    expect(switched.sort()).toEqual(SERVER_TRANSFORM)
  })
})
