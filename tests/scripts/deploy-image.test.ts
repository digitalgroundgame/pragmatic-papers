import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"

const WORKFLOW = resolve(__dirname, "../../.github/workflows/deploy-image.yml")
const DEPLOYMENTS = resolve(__dirname, "../../.github/workflows/deployments.yml")

interface Job {
  if: string
  needs?: string
  environment: { name: string; deployment: boolean }
  outputs?: Record<string, string>
  env: Record<string, string>
  steps: {
    id?: string
    name?: string
    uses?: string
    run?: string
    env?: Record<string, string>
    with?: Record<string, string>
  }[]
}

const jobs = () =>
  (parse(readFileSync(WORKFLOW, "utf8")) as { jobs: { switch: Job; deploy: Job } }).jobs
const job = () => jobs().deploy

/** Evaluates a GitHub expression that only compares strings with ==, !=, && and ||. */
function evaluate(expression: string, ref: string, vars: Record<string, string>): unknown {
  const js = expression.trim().replace(/^\$\{\{|\}\}$/g, "")
  const proxy = new Proxy(vars, { get: (target, key: string) => target[key] ?? "" })
  return new Function("github", "vars", `return (${js})`)({ ref_name: ref }, proxy)
}

/** Runs the switch job's step in bash and returns what it writes to GITHUB_OUTPUT. */
function readSwitch(appUuid: string): string {
  const dir = mkdtempSync(join(tmpdir(), "deploy-image-"))
  try {
    const output = join(dir, "output")
    const step = jobs().switch.steps.find(({ id }) => id === "switch")!
    execFileSync("bash", ["-eo", "pipefail", "-c", step.run!], {
      env: { ...process.env, APP_UUID: appUuid, GITHUB_OUTPUT: output },
    })
    return readFileSync(output, "utf8").trim()
  } finally {
    rmSync(dir, { recursive: true })
  }
}

describe("deploy-image.yml", () => {
  it.each([
    ["dev", true],
    ["main", true],
    ["feat/x", false],
  ])("on %s reads the switch: %s", (ref, runs) => {
    expect(evaluate(jobs().switch.if, ref, {})).toBe(runs)
  })

  it("does nothing until the environment has COOLIFY_APP_UUID", () => {
    const { switch: gate, deploy } = jobs()
    const step = gate.steps.find(({ id }) => id === "switch")!
    expect(step.env!.APP_UUID).toBe("${{ vars.COOLIFY_APP_UUID }}")
    expect(readSwitch("")).toBe("on=false")
    expect(readSwitch("staging-uuid")).toBe("on=true")
    expect(gate.outputs!.on).toBe("${{ steps.switch.outputs.on }}")
    expect(deploy.needs).toBe("switch")
    expect(deploy.if).toBe("needs.switch.outputs.on == 'true'")
  })

  // The environments deployments.yml records its Deployments in: a second Deployment per
  // push would show there as another deploy.
  it.each([
    ["dev", "Staging"],
    ["main", "Production"],
  ])("on %s both jobs use the %s environment, without a Deployment", (ref, name) => {
    for (const { environment } of Object.values(jobs())) {
      expect(evaluate(environment.name, ref, {})).toBe(name)
      expect(environment.deployment).toBe(false)
    }
    const recorded = parse(readFileSync(DEPLOYMENTS, "utf8")) as { jobs: { wait: Job } }
    expect(evaluate(recorded.jobs.wait.environment.name, ref, {})).toBe(name)
  })

  it.each([
    ["dev", "staging"],
    ["main", "production"],
  ])("deploys %s as %s to its environment's app", (ref, target) => {
    const { env, steps } = job()
    expect(evaluate(env.TARGET!, ref, {})).toBe(target)
    const deploy = steps.find((step) => step.name === "Deploy to Coolify")!
    expect(deploy.env!.COOLIFY_APP_UUID).toBe("${{ vars.COOLIFY_APP_UUID }}")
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
