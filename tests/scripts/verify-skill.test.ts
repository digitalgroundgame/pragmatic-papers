import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

import { SEED_LOGINS } from "@/endpoints/seed/configurations"

import { readArgs as args, SEED_PASSWORD } from "../../.claude/skills/verify/shoot.ts"

const ROOT = resolve(__dirname, "../..")
const read = (file: string) => readFileSync(join(ROOT, file), "utf8")

describe("shoot.ts readArgs()", () => {
  it("shoots a path on the local dev server, desktop and light, signed out", () => {
    expect(args(["/articles/some-slug"], {})).toEqual({
      url: "http://localhost:8000/articles/some-slug",
      base: "http://localhost:8000",
      email: undefined,
      member: false,
      out: "/tmp/verify/articles-some-slug.png",
      phone: false,
      dark: false,
      full: false,
    })
  })

  it("signs in as a seeded user and names the picture after the options", () => {
    const options = args(["/", "--as", "editor", "--phone", "--dark", "--full"], {})
    expect(options).toMatchObject({
      email: "editor@example.com",
      out: "/tmp/verify/home-phone-dark.png",
      phone: true,
      dark: true,
      full: true,
    })
  })

  it("signs a member in through their session rather than a password", () => {
    expect(args(["/account", "--as", "member"], {})).toMatchObject({
      email: "member@example.com",
      member: true,
    })
    expect(args(["/account", "--as", "editor"], {})).toMatchObject({ member: false })
  })

  it("takes another site and file", () => {
    const options = args(["/admin", "--out", "/tmp/a.png"], {
      VERIFY_URL: "http://localhost:3000/",
    })
    expect(options).toMatchObject({ url: "http://localhost:3000/admin", out: "/tmp/a.png" })
  })

  it.each([[[]], [["articles"]], [["/a", "/b"]]])("refuses %j with the usage", (argv) => {
    expect(() => args(argv, {})).toThrow("Usage: shoot.ts")
  })

  it("refuses an option it doesn't know", () => {
    expect(() => args(["/", "--mobile"], {})).toThrow()
  })
})

describe("the verify skill", () => {
  const skill = read(".claude/skills/verify/SKILL.md")
  const users = read("src/endpoints/seed/users.ts")

  it("names seeded users that exist, with the seed's password", () => {
    const roles = [...skill.matchAll(/^\| `(\w+)`\s+\|/gm)].map(([, role]) => role)
    expect(roles).toEqual([...SEED_LOGINS])
    for (const role of roles) {
      const email = /^writer\d$/.test(role!)
        ? "writer${index + 1}@example.com"
        : `${role}@example.com`
      expect(users, role).toContain(email)
    }
    expect(users).toContain(`password: "${SEED_PASSWORD}"`)
    expect(skill).toContain(`\`${SEED_PASSWORD}\``)
  })

  it("runs scripts and files that exist", () => {
    const { scripts } = JSON.parse(read("package.json")) as { scripts: Record<string, string> }
    for (const [, script] of skill.matchAll(/\bpnpm (dev[\w:-]*)/g)) {
      expect(scripts, script).toHaveProperty(script!)
    }
    for (const [, file] of skill.matchAll(
      /((?:scripts|\.claude\/skills)\/[\w./-]+\.(?:ts|mjs))/g,
    )) {
      expect(() => read(file!), file).not.toThrow()
    }
  })

  it("keeps the dev database apart from the one tests use", () => {
    expect(skill).toContain("5432/pp_dev")
    expect(skill).not.toMatch(/DATABASE_URI=\S+pp_test/)
  })

  it("refuses to run a command on a developer's machine before its own database is up", () => {
    const dir = mkdtempSync(join(tmpdir(), "verify-skill-"))
    const script = join(dir, ".claude/skills/verify/local.sh")
    mkdirSync(dirname(script), { recursive: true })
    copyFileSync(join(ROOT, ".claude/skills/verify/local.sh"), script)
    const { status, stdout } = spawnSync("bash", [script, "run", "echo", "ran"], {
      encoding: "utf8",
    })
    rmSync(dir, { recursive: true })
    expect(status).toBe(1)
    expect(stdout).toBe("")
  })

  it("never runs the seed that empties a developer's own database", () => {
    const commands = [...skill.matchAll(/^```bash\n([\s\S]+?)^```/gm)].map(([, block]) => block)
    expect(commands.length).toBeGreaterThan(0)
    expect(commands.join("\n")).not.toMatch(/dev:db-seed|:9000\b/)
    expect(commands.join("\n")).toContain(".claude/skills/verify/local.sh start")
  })
})
