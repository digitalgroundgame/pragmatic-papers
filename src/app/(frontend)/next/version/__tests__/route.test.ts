import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { GET } from "../route"

describe("/next/version", () => {
  beforeEach(() => {
    vi.stubEnv("IMAGE_COMMIT", "")
    vi.stubEnv("SOURCE_COMMIT", "")
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("names the commit Coolify built, uncached", async () => {
    vi.stubEnv("SOURCE_COMMIT", "0123abcd")

    const response = GET()

    expect(response.status).toBe(200)
    expect(response.headers.get("cache-control")).toBe("no-store")
    await expect(response.json()).resolves.toEqual({ commit: "0123abcd" })
  })

  it("names the image's commit over the HEAD Coolify sets on a Docker Image app", async () => {
    vi.stubEnv("IMAGE_COMMIT", "4567cdef")
    vi.stubEnv("SOURCE_COMMIT", "HEAD")

    await expect(GET().json()).resolves.toEqual({ commit: "4567cdef" })
  })

  it("answers null where nothing sets the commit", async () => {
    await expect(GET().json()).resolves.toEqual({ commit: null })
  })
})
