import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { describe, expect, it } from "vitest"

const require = createRequire(import.meta.url)

const readManifest = (
  name: string,
): { version: string; peerDependencies?: Record<string, string> } =>
  JSON.parse(readFileSync(require.resolve(`${name}/package.json`), "utf8")) as {
    version: string
    peerDependencies?: Record<string, string>
  }

const parse = (version: string): number[] => version.split(".").map((part) => Number.parseInt(part))

// pnpm only warns when a peer is too old, and Dependabot bumps the adapter without its peers,
// so an OpenNext bump can land on a wrangler it no longer supports.
describe("@opennextjs/cloudflare peers", () => {
  const peers = readManifest("@opennextjs/cloudflare").peerDependencies ?? {}

  it("asks for wrangler with a caret range", () => {
    expect(peers.wrangler).toMatch(/^\^\d+\.\d+\.\d+$/)
  })

  it("gets a wrangler inside that range", () => {
    const [major = 0, minor = 0, patch = 0] = parse(peers.wrangler?.slice(1) ?? "0.0.0")
    const [haveMajor = 0, haveMinor = 0, havePatch = 0] = parse(readManifest("wrangler").version)
    expect(haveMajor, "wrangler major").toBe(major)
    expect(
      haveMinor * 1e6 + havePatch,
      `wrangler ${readManifest("wrangler").version} is older than ${peers.wrangler}`,
    ).toBeGreaterThanOrEqual(minor * 1e6 + patch)
  })
})
