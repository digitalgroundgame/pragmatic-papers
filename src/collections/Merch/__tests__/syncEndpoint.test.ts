import type { PayloadRequest } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Merch } from "../index"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

function sync(role: string) {
  const endpoint = (Merch.endpoints || []).find((e) => e.path === "/sync")
  if (!endpoint) throw new Error("expected a /sync endpoint")
  const jobs = {
    queue: vi.fn(async () => ({ id: 7 })),
    run: vi.fn(async () => ({})),
    runByID: vi.fn(async () => ({})),
  }
  const req = { user: { id: 1, roles: [role] }, payload: { jobs } } as unknown as PayloadRequest
  return { jobs, response: Promise.resolve(endpoint.handler(req)) }
}

describe("POST /api/merch/sync", () => {
  beforeEach(() => {
    vi.stubEnv("SHOPIFY_STORE_DOMAIN", "store.example.org")
    vi.stubEnv("SHOPIFY_STOREFRONT_ACCESS_TOKEN", "shpat_test")
    vi.stubEnv("SHOPIFY_API_VERSION", "2026-07")
    vi.stubEnv("BUILD_ENV", "production")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("reports a sync on a deployed site with credentials", async () => {
    const { jobs, response } = sync("admin")
    expect(await (await response).json()).toMatchObject({ jobId: 7, configured: true })
    // Running the queue would run whichever job has waited longest, not this one.
    expect(jobs.runByID).toHaveBeenCalledExactlyOnceWith({ id: 7 })
    expect(jobs.run).not.toHaveBeenCalled()
  })

  it("says nothing was synced off a deployed site", async () => {
    vi.stubEnv("BUILD_ENV", "")
    const { response } = sync("admin")
    expect(await (await response).json()).toMatchObject({ configured: false })
  })

  it("refuses anyone but an admin", async () => {
    const { jobs, response } = sync("editor")
    expect((await response).status).toBe(401)
    expect(jobs.queue).not.toHaveBeenCalled()
  })
})
