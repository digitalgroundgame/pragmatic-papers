import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const WORKFLOW = resolve(__dirname, "../../.github/workflows/deploy-image.yml")

interface Job {
  if: string
  env: Record<string, string>
  steps: {
    name?: string
    uses?: string
    env?: Record<string, string>
    with?: Record<string, string>
  }[]
}

const job = () => (parse(readFileSync(WORKFLOW, "utf8")) as { jobs: { deploy: Job } }).jobs.deploy

/** Evaluates a GitHub expression that only compares strings with ==, !=, && and ||. */
function evaluate(expression: string, ref: string, vars: Record<string, string>): unknown {
  const js = expression.trim().replace(/^\$\{\{|\}\}$/g, "")
  const proxy = new Proxy(vars, { get: (target, key: string) => target[key] ?? "" })
  return new Function("github", "vars", `return (${js})`)({ ref_name: ref }, proxy)
}

const BOTH = {
  COOLIFY_STAGING_GHCR_APP_UUID: "staging-uuid",
  COOLIFY_PRODUCTION_GHCR_APP_UUID: "production-uuid",
}

describe("deploy-image.yml", () => {
  it.each([
    ["dev", BOTH, true],
    ["main", BOTH, true],
    ["dev", { COOLIFY_PRODUCTION_GHCR_APP_UUID: "production-uuid" }, false],
    ["main", { COOLIFY_STAGING_GHCR_APP_UUID: "staging-uuid" }, false],
    ["feat/x", BOTH, false],
  ])("on %s with %j runs: %s", (ref, vars, runs) => {
    expect(Boolean(evaluate(job().if, ref, vars))).toBe(runs)
  })

  it.each([
    ["dev", "staging", "staging-uuid"],
    ["main", "production", "production-uuid"],
  ])("deploys %s as %s to its own app", (ref, target, uuid) => {
    const { env, steps } = job()
    expect(evaluate(env.TARGET!, ref, BOTH)).toBe(target)
    const deploy = steps.find((step) => step.name === "Deploy to Coolify")!
    expect(evaluate(deploy.env!.COOLIFY_APP_UUID!, ref, BOTH)).toBe(uuid)
    expect(deploy.env!.IMAGE).toBe("${{ steps.image.outputs.name }}")
    expect(deploy.env!.TAG).toBe("${{ steps.image.outputs.tag }}")
    const build = steps.find((step) => step.uses === "./.github/actions/build-app-image")!
    expect(build.with!["build-env"]).toBe("${{ env.TARGET }}")
    expect(build.with!["save-artifact"]).toBe("false")
  })

  it.each([
    ["dev", "staging"],
    ["main", "production"],
  ])("pushes %s's tag, the one dockerfiles/ghcr/%s.Dockerfile pulls", (ref, target) => {
    const build = job().steps.find((step) => step.uses === "./.github/actions/build-app-image")!
    const pushed = build.with!["push-tag"]!.trim().split("\n")
    expect(pushed).toHaveLength(2)
    expect(pushed[1]).toBe("${{ steps.image.outputs.name }}:${{ github.ref_name }}")
    const name = `ghcr.io/digitalgroundgame/pragmatic-papers-${target}`
    const dockerfile = readFileSync(
      resolve(__dirname, `../../dockerfiles/ghcr/${target}.Dockerfile`),
      "utf8",
    )
    expect(dockerfile).toMatch(new RegExp(`^FROM ${name}:${ref}$`, "m"))
    // Coolify reads a Dockerfile app's health check from the file itself.
    expect(dockerfile).toMatch(/^HEALTHCHECK .*--start-period=300s/m)
  })

  it("builds production against its canonical URL and staging against its own", () => {
    const build = job().steps.find((step) => step.uses === "./.github/actions/build-app-image")!
    const vars = { SHOWCASE_STAGING_URL: "https://staging.example" }
    expect(evaluate(build.with!["server-url"]!, "main", vars)).toBe("https://pragmaticpapers.com")
    expect(evaluate(build.with!["server-url"]!, "dev", vars)).toBe("https://staging.example")
  })
})
