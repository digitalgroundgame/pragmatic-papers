import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it, vi } from "vitest"
import { parse } from "yaml"

import { ATTEMPTS, main, readConfig, WAIT_MS } from "../../scripts/revalidate-worker"

const CONFIG = { url: "https://worker.example", secret: "s3cret", build: "new" }

/** Dependencies whose fetch gives each answer in turn, then keeps giving the last. */
function deps(...answers: (() => Response)[]) {
  let call = 0
  return {
    fetch: vi.fn<typeof fetch>(async () => answers[Math.min(call++, answers.length - 1)]!()),
    sleep: vi.fn(async () => undefined),
    log: vi.fn(),
  }
}

const answeredBy = (build?: string) => () => Response.json({ revalidated: true, build })

const workflow = readFileSync(resolve(__dirname, "../../.github/workflows/worker.yml"), "utf8")

describe("revalidate-worker", () => {
  it("asks once when the deployed build answers", async () => {
    const fake = deps(answeredBy("new"))
    await main(CONFIG, fake)

    expect(fake.fetch).toHaveBeenCalledExactlyOnceWith(
      "https://worker.example/next/revalidate-all",
      expect.objectContaining({ method: "POST", headers: { Authorization: "Bearer s3cret" } }),
    )
    expect(fake.sleep).not.toHaveBeenCalled()
  })

  it("asks again while the version before answers, whether or not it names its build", async () => {
    const fake = deps(answeredBy(), answeredBy("old"), answeredBy("new"))
    await main(CONFIG, fake)

    expect(fake.fetch).toHaveBeenCalledTimes(3)
    expect(fake.sleep.mock.calls).toEqual([[WAIT_MS], [WAIT_MS]])
  })

  it("asks again after an error status or a failed request", async () => {
    const fake = deps(
      () => new Response("down", { status: 503 }),
      () => {
        throw new Error("connection reset")
      },
      answeredBy("new"),
    )
    await main(CONFIG, fake)

    expect(fake.fetch).toHaveBeenCalledTimes(3)
    expect(fake.log).toHaveBeenCalledWith(expect.stringContaining("answered 503"))
    expect(fake.log).toHaveBeenCalledWith(expect.stringContaining("connection reset"))
  })

  it("fails when the deployed build never answers", async () => {
    const fake = deps(answeredBy("old"))

    await expect(main(CONFIG, fake)).rejects.toThrow("Build new never answered")
    expect(fake.fetch).toHaveBeenCalledTimes(ATTEMPTS)
  })

  it("reads the Worker's URL, the secret and the build", () => {
    const env = { SERVER_URL: CONFIG.url, SITE_PAYLOAD_SECRET: CONFIG.secret }

    expect(readConfig(env, "new\n")).toEqual(CONFIG)
    expect(() => readConfig({ ...env, SERVER_URL: "" }, "new")).toThrow("SERVER_URL is not set")
    expect(() => readConfig(env, "\n")).toThrow("BUILD_ID is empty")
  })

  it("runs in worker.yml between the deploy and the warm-up", () => {
    const order = [
      "opennextjs-cloudflare deploy",
      "run: node scripts/revalidate-worker.ts",
      "/next/warm-worker",
    ].map((step) => workflow.lastIndexOf(step))

    expect(order).not.toContain(-1)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  it("times out before the deploy job does, so a hung deploy is reported", () => {
    const { deploy } = (
      parse(workflow) as {
        jobs: {
          deploy: {
            "timeout-minutes": number
            steps: { run?: string; "timeout-minutes"?: number }[]
          }
        }
      }
    ).jobs
    const step = deploy.steps.find(({ run }) => run === "node scripts/revalidate-worker.ts")
    const limits = deploy.steps.map((each) => each["timeout-minutes"] ?? 0)
    // The steps without a limit, mostly the build, take about 4 minutes together.
    const buildMinutes = 15

    expect(step).toHaveProperty("timeout-minutes")
    expect(limits.reduce((sum, minutes) => sum + minutes, buildMinutes)).toBeLessThan(
      deploy["timeout-minutes"],
    )
  })
})
