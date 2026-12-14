import { describe, expect, it } from "vitest"

import { type Deps, main, readConfig } from "../../scripts/coolify-image-deploy"

const ENV = {
  COOLIFY_DASHBOARD_URL: "https://coolify.test/api/v1/",
  COOLIFY_API_TOKEN: "coolify-token",
  COOLIFY_APP_UUID: "staging-uuid",
  TARGET: "staging",
}
const TIMING = { pollMs: 1_000, timeoutMs: 5_000 }

interface Call {
  method: string
  url: string
  auth: string
}

/**
 * A fake Coolify. Each read of the deployment returns the next entry of `statuses` (the
 * last repeats); a number is answered as that HTTP status instead. `deployStatus` and
 * `deployed` are its answer to the deploy request.
 */
function harness({
  statuses = ["finished"] as (string | number)[],
  deployStatus = 200,
  deployed = { deployments: [{ message: "queued", deployment_uuid: "dep-1" }] } as unknown,
} = {}) {
  const calls: Call[] = []
  const logs: string[] = []
  let clock = 0
  let read = 0
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

  const deps: Deps = {
    fetch: (async (input: string | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      const headers = init?.headers as Record<string, string>
      calls.push({ method, url, auth: headers.Authorization ?? "" })
      if (url.includes("/deploy?")) return json(deployed, deployStatus)
      const entry = statuses[Math.min(read++, statuses.length - 1)]!
      return typeof entry === "number"
        ? json({ message: "nope" }, entry)
        : json({ deployment_uuid: "dep-1", status: entry })
    }) as typeof fetch,
    sleep: async (ms) => {
      clock += ms
    },
    now: () => clock,
    log: (message) => logs.push(message),
  }
  return { deps, calls, logs }
}

describe("readConfig", () => {
  it("strips the API path from the dashboard URL", () => {
    expect(readConfig(ENV)).toEqual({
      coolifyUrl: "https://coolify.test",
      coolifyToken: "coolify-token",
      appUuid: "staging-uuid",
      target: "staging",
    })
  })

  it("is null without the app's UUID, which switches the deploy off", () => {
    expect(readConfig({ ...ENV, COOLIFY_APP_UUID: " " })).toBeNull()
  })
})

describe("coolify-image-deploy", () => {
  it("forces the app's build, so it pulls the new image, and waits for Coolify", async () => {
    const { deps, calls, logs } = harness({ statuses: [404, "queued", "in_progress", "finished"] })

    expect(await main([], ENV, deps, TIMING)).toBe(0)

    expect(calls[0]).toEqual({
      method: "POST",
      url: "https://coolify.test/api/v1/deploy?uuid=staging-uuid&force=true",
      auth: "Bearer coolify-token",
    })
    expect(calls.slice(1).every((c) => c.url.endsWith("/api/v1/deployments/dep-1"))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining(["Coolify: in_progress", "The new image is live on staging."]),
    )
  })

  it("fails when Coolify's deployment fails", async () => {
    const { deps, logs } = harness({ statuses: ["in_progress", "failed"] })

    expect(await main([], ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/::error::.*ended failed; the previous container keeps serving/)
  })

  it("retries a 5xx while polling, and gives up at the deadline", async () => {
    const { deps, logs } = harness({ statuses: [502, "in_progress"] })

    expect(await main([], ENV, deps, TIMING)).toBe(1)
    expect(logs).toEqual(expect.arrayContaining([expect.stringMatching(/poll failed, retrying/)]))
    expect(logs.at(-1)).toMatch(/hadn't finished after .* \(last status: in_progress\)/)
  })

  it("stops at once when Coolify refuses the deploy", async () => {
    const { deps, calls, logs } = harness({ deployStatus: 403 })

    expect(await main([], ENV, deps, TIMING)).toBe(1)
    expect(calls).toHaveLength(1)
    expect(logs.at(-1)).toMatch(/::error::POST \/deploy\?uuid=staging-uuid&force=true → 403/)
  })

  it("fails when Coolify queues nothing", async () => {
    const { deps, logs } = harness({ deployed: { deployments: [{ message: "No resources" }] } })

    expect(await main([], ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/didn't queue a deployment: No resources/)
  })

  it("does nothing when Coolify isn't configured", async () => {
    const { deps, calls } = harness()

    expect(await main([], { ...ENV, COOLIFY_APP_UUID: "" }, deps, TIMING)).toBe(0)
    expect(calls).toEqual([])
  })

  it("refuses arguments", async () => {
    const { deps, calls } = harness()
    expect(await main(["dev-0123"], ENV, deps, TIMING)).toBe(2)
    expect(calls).toEqual([])
  })
})
