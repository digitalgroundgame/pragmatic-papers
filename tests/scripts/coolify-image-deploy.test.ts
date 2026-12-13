import { describe, expect, it } from "vitest"

import { type Deps, main, readConfig, TAG_PATTERN } from "../../scripts/coolify-image-deploy"

const ENV = {
  COOLIFY_DASHBOARD_URL: "https://coolify.test/api/v1/",
  COOLIFY_API_TOKEN: "coolify-token",
  COOLIFY_APP_UUID: "staging-uuid",
  TARGET: "staging",
}
const TAG = "dev-0123456789ab"
const TIMING = { pollMs: 1_000, timeoutMs: 5_000 }

interface Call {
  method: string
  url: string
  auth: string
  body?: unknown
}

/**
 * A fake Coolify. Each read of the deployment returns the next entry of `statuses` (the
 * last repeats); a number is answered as that HTTP status instead. `patchStatus` and
 * `deployed` are its answers to setting the tag and to the deploy request.
 */
function harness({
  statuses = ["finished"] as (string | number)[],
  patchStatus = 200,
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
      calls.push({
        method,
        url,
        auth: headers.Authorization ?? "",
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      })
      if (method === "PATCH") return json({ uuid: "staging-uuid" }, patchStatus)
      if (url.includes("/deploy?")) return json(deployed)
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
  it("sets the app's tag, deploys it and waits for Coolify to finish", async () => {
    const { deps, calls, logs } = harness({ statuses: [404, "queued", "in_progress", "finished"] })

    expect(await main([TAG], ENV, deps, TIMING)).toBe(0)

    expect(calls.slice(0, 2)).toEqual([
      {
        method: "PATCH",
        url: "https://coolify.test/api/v1/applications/staging-uuid",
        auth: "Bearer coolify-token",
        body: { docker_registry_image_tag: TAG },
      },
      {
        method: "POST",
        url: "https://coolify.test/api/v1/deploy?uuid=staging-uuid",
        auth: "Bearer coolify-token",
        body: undefined,
      },
    ])
    expect(calls.slice(2).every((c) => c.url.endsWith("/api/v1/deployments/dep-1"))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining(["Coolify: in_progress", `${TAG} is live on staging.`]),
    )
  })

  it("fails when Coolify's deployment fails", async () => {
    const { deps, logs } = harness({ statuses: ["in_progress", "failed"] })

    expect(await main([TAG], ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/::error::.*ended failed; the previous container keeps serving/)
  })

  it("retries a 5xx while polling, and gives up at the deadline", async () => {
    const { deps, logs } = harness({ statuses: [502, "in_progress"] })

    expect(await main([TAG], ENV, deps, TIMING)).toBe(1)
    expect(logs).toEqual(expect.arrayContaining([expect.stringMatching(/poll failed, retrying/)]))
    expect(logs.at(-1)).toMatch(/hadn't finished after .* \(last status: in_progress\)/)
  })

  it("stops at once when Coolify refuses the tag, without deploying", async () => {
    const { deps, calls, logs } = harness({ patchStatus: 403 })

    expect(await main([TAG], ENV, deps, TIMING)).toBe(1)
    expect(calls).toHaveLength(1)
    expect(logs.at(-1)).toMatch(/::error::PATCH \/applications\/staging-uuid → 403/)
  })

  it("fails when Coolify queues nothing", async () => {
    const { deps, logs } = harness({ deployed: { deployments: [{ message: "No resources" }] } })

    expect(await main([TAG], ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/didn't queue a deployment: No resources/)
  })

  it("does nothing when Coolify isn't configured", async () => {
    const { deps, calls } = harness()

    expect(await main([TAG], { ...ENV, COOLIFY_APP_UUID: "" }, deps, TIMING)).toBe(0)
    expect(calls).toEqual([])
  })

  it.each([[[]], [["a", "b"]], [["-bad"]], [["has space"]]])(
    "refuses arguments %j",
    async (args) => {
      const { deps, calls } = harness()
      expect(await main(args, ENV, deps, TIMING)).toBe(2)
      expect(calls).toEqual([])
    },
  )

  it("accepts the tags deploy-image.yml pushes", () => {
    expect(TAG_PATTERN.test("main-0123456789ab")).toBe(true)
    expect(TAG_PATTERN.test(TAG)).toBe(true)
  })
})
