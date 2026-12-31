import { afterEach, describe, expect, it, vi } from "vitest"

import { type Deps, defaultDeps, main, readConfig, run } from "../../scripts/coolify-image-deploy"

const ENV = {
  COOLIFY_DASHBOARD_URL: "https://coolify.test/api/v1/",
  COOLIFY_API_TOKEN: "coolify-token",
  COOLIFY_APP_UUID: "staging-uuid",
  TARGET: "staging",
}
const IMAGE = "ghcr.io/digitalgroundgame/pragmatic-papers-staging"
const TAG = "dev-0123456789ab"
const ARGS = [IMAGE, TAG]
const TIMING = { pollMs: 1_000, timeoutMs: 5_000 }

interface Call {
  method: string
  url: string
  auth: string
  body?: unknown
}

/**
 * A fake Coolify. `app` is its answer about the application. Each read of the deployment
 * returns the next entry of `statuses` (the last repeats); a number is answered as that
 * HTTP status instead. `deployStatus`/`deployed` and `patchStatus` answer the deploy
 * request and setting the tag.
 */
function harness({
  app = { build_pack: "dockerfile" } as Record<string, unknown>,
  statuses = ["finished"] as (string | number)[],
  deployStatus = 200,
  deployed = { deployments: [{ message: "queued", deployment_uuid: "dep-1" }] } as unknown,
  patchStatus = 200,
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
        ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}),
      })
      if (url.endsWith("/applications/staging-uuid"))
        return method === "PATCH" ? json({}, patchStatus) : json(app)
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

const APP_URL = "https://coolify.test/api/v1/applications/staging-uuid"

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
  it("forces a Dockerfile app's build, so it pulls the new image, and waits", async () => {
    const { deps, calls, logs } = harness({ statuses: [404, "queued", "in_progress", "finished"] })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(0)

    expect(calls.slice(0, 2)).toEqual([
      { method: "GET", url: APP_URL, auth: "Bearer coolify-token" },
      {
        method: "POST",
        url: "https://coolify.test/api/v1/deploy?uuid=staging-uuid&force=true",
        auth: "Bearer coolify-token",
      },
    ])
    expect(calls.slice(2).every((c) => c.url.endsWith("/api/v1/deployments/dep-1"))).toBe(true)
    expect(logs).toEqual(
      expect.arrayContaining(["Coolify: in_progress", `${IMAGE}:${TAG} is live on staging.`]),
    )
  })

  it("sets a Docker Image app's tag to this commit's, then deploys it", async () => {
    const { deps, calls } = harness({
      app: { build_pack: "dockerimage", docker_registry_image_name: IMAGE },
    })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(0)

    expect(calls.slice(0, 3)).toEqual([
      { method: "GET", url: APP_URL, auth: "Bearer coolify-token" },
      {
        method: "PATCH",
        url: APP_URL,
        auth: "Bearer coolify-token",
        body: { docker_registry_image_tag: TAG },
      },
      {
        method: "POST",
        url: "https://coolify.test/api/v1/deploy?uuid=staging-uuid",
        auth: "Bearer coolify-token",
      },
    ])
  })

  it("refuses a Docker Image app set up for another image", async () => {
    const { deps, calls, logs } = harness({
      app: { build_pack: "dockerimage", docker_registry_image_name: `${IMAGE}-other` },
    })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(calls).toHaveLength(1)
    expect(logs.at(-1)).toMatch(/runs .*-other, not .*-staging/)
  })

  it("refuses any other build pack", async () => {
    const { deps, calls, logs } = harness({ app: { build_pack: "nixpacks" } })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(calls).toHaveLength(1)
    expect(logs.at(-1)).toMatch(/build pack "nixpacks"/)
  })

  it("fails when Coolify's deployment fails", async () => {
    const { deps, logs } = harness({ statuses: ["in_progress", "failed"] })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/::error::.*ended failed; the previous container keeps serving/)
  })

  it("retries a 5xx while polling, and gives up at the deadline", async () => {
    const { deps, logs } = harness({ statuses: [502, "in_progress"] })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(logs).toEqual(expect.arrayContaining([expect.stringMatching(/poll failed, retrying/)]))
    expect(logs.at(-1)).toMatch(/hadn't finished after .* \(last status: in_progress\)/)
  })

  it("stops at once when Coolify refuses the deploy", async () => {
    const { deps, calls, logs } = harness({ deployStatus: 403 })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(calls).toHaveLength(2)
    expect(logs.at(-1)).toMatch(/::error::POST \/deploy\?uuid=staging-uuid&force=true → 403/)
  })

  it("stops without deploying when Coolify refuses the tag", async () => {
    const { deps, calls } = harness({
      app: { build_pack: "dockerimage", docker_registry_image_name: IMAGE },
      patchStatus: 403,
    })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(calls.map((c) => c.method)).toEqual(["GET", "PATCH"])
  })

  it("fails when Coolify queues nothing", async () => {
    const { deps, logs } = harness({ deployed: { deployments: [{ message: "No resources" }] } })

    expect(await main(ARGS, ENV, deps, TIMING)).toBe(1)
    expect(logs.at(-1)).toMatch(/didn't queue a deployment: No resources/)
  })

  it("does nothing when Coolify isn't configured", async () => {
    const { deps, calls } = harness()

    expect(await main(ARGS, { ...ENV, COOLIFY_APP_UUID: "" }, deps, TIMING)).toBe(0)
    expect(calls).toEqual([])
  })

  it.each([[[]], [[IMAGE]], [["no-slash", TAG]], [[IMAGE, "-bad"]], [[IMAGE, TAG, "x"]]])(
    "refuses arguments %j",
    async (args) => {
      const { deps, calls } = harness()
      expect(await main(args, ENV, deps, TIMING)).toBe(2)
      expect(calls).toEqual([])
    },
  )
})

describe("run", () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it("skips with exit code 0 when the workflow passes no Coolify settings", async () => {
    vi.stubEnv("COOLIFY_DASHBOARD_URL", "")
    const write = vi.spyOn(process.stdout, "write").mockReturnValue(true)

    expect(await run({ args: ARGS })).toBe(0)
    expect(write).toHaveBeenCalledWith(expect.stringContaining("skipping"))
    write.mockRestore()
  })

  it("uses the real fetch, timers and clock", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("ok"))
    vi.stubGlobal("fetch", fetch)
    vi.useFakeTimers({ now: 42 })

    await defaultDeps.fetch("https://coolify.test/x")
    expect(fetch).toHaveBeenCalledWith("https://coolify.test/x")
    expect(defaultDeps.now()).toBe(42)

    let slept = false
    const sleeping = defaultDeps.sleep(1_000).then(() => (slept = true))
    await vi.advanceTimersByTimeAsync(999)
    expect(slept).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    await sleeping
    expect(slept).toBe(true)
  })
})
