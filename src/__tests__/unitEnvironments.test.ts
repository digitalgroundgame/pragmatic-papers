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
