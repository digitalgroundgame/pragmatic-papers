// @vitest-environment node
import { isCsrfOriginAllowed } from "next/dist/server/app-render/csrf-protection"
import { afterEach, describe, expect, it, vi } from "vitest"

// next.config.ts reads SERVER_URL when it loads, so each case loads it again.
async function allowedOrigins(serverUrl: string): Promise<string[]> {
  vi.stubEnv("SERVER_URL", serverUrl)
  vi.resetModules()
  const { default: nextConfig } = await import("../../next.config")
  return nextConfig.experimental?.serverActions?.allowedOrigins ?? []
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("Server Actions allowed origins", () => {
  // Production's admin panel is opened at pragmaticpapers.com and served by Coolify at
  // origin.pragmaticpapers.com, whose proxy sets X-Forwarded-Host to that name. Next
  // compares the browser's Origin with it, so the public host has to be allowed.
  it("allow actions from the site's public host", async () => {
    const origins = await allowedOrigins("https://pragmaticpapers.com")
    expect(isCsrfOriginAllowed("pragmaticpapers.com", origins)).toBe(true)
  })

  it("keep the port of a local SERVER_URL", async () => {
    const origins = await allowedOrigins("http://localhost:8000")
    expect(isCsrfOriginAllowed("localhost:8000", origins)).toBe(true)
  })

  it("don't allow other hosts", async () => {
    const origins = await allowedOrigins("https://pragmaticpapers.com")
    expect(isCsrfOriginAllowed("evil.example", origins)).toBe(false)
    expect(isCsrfOriginAllowed("pragmaticpapers.com.evil.example", origins)).toBe(false)
    expect(isCsrfOriginAllowed("staging.pragmaticpapers.com", origins)).toBe(false)
  })
})
