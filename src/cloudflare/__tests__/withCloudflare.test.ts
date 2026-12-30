// @vitest-environment node
import type { NextConfig } from "next"
import { describe, expect, it } from "vitest"

import { WORKER_SERVER_STUBS, WORKER_STUBS, withCloudflare } from "../withCloudflare"

type WebpackFn = NonNullable<NextConfig["webpack"]>

class NormalModuleReplacementPlugin {
  constructor(
    readonly pattern: RegExp,
    readonly replacement: string,
  ) {}
}

function runWebpack(config: NextConfig, isServer: boolean) {
  const webpackConfig = {
    externals: ["drizzle-kit", "sharp", "@google-analytics/data", "pino"],
    resolve: { alias: { existing: "/somewhere" } },
    plugins: [] as unknown[],
  }
  const options = { isServer, webpack: { NormalModuleReplacementPlugin } }
  return (config.webpack as WebpackFn)(
    webpackConfig,
    options as unknown as Parameters<WebpackFn>[1],
  )
}

describe("withCloudflare", () => {
  const base: NextConfig = {
    output: "standalone",
    serverExternalPackages: ["drizzle-kit", "sharp", "pino", "@google-analytics/data"],
    webpack: (config) => ({ ...config, fromBase: true }),
  }
  const config = withCloudflare(base)

  it("keeps the base config", () => {
    expect(config.output).toBe("standalone")
  })

  it("turns on client-side navigation, keeping the base env", () => {
    const withEnv = withCloudflare({ ...base, env: { KEPT: "yes" } })
    expect(withEnv.env).toEqual({ KEPT: "yes", NEXT_PUBLIC_CLIENT_NAVIGATION: "true" })
  })

  it("takes the stubbed packages off serverExternalPackages", () => {
    expect(config.serverExternalPackages).toEqual(["drizzle-kit", "pino"])
  })

  it("leaves drizzle-kit external, since Payload only requires it at runtime for migrations", () => {
    expect(WORKER_STUBS).not.toContain("drizzle-kit/api")
    expect(runWebpack(config, true).resolve.alias).not.toHaveProperty("drizzle-kit/api$")
  })

  it("traces pg-cloudflare, which Node's resolution never reaches", () => {
    expect(config.outputFileTracingIncludes?.["/**/*"]).toEqual([
      expect.stringContaining("pg-cloudflare"),
    ])
  })

  it("runs the base webpack function, then aliases each stub", () => {
    const resolved = runWebpack(config, false)
    expect(resolved.fromBase).toBe(true)
    expect(resolved.externals).toEqual(["drizzle-kit", "pino"])
    expect(resolved.resolve.alias.existing).toBe("/somewhere")
    for (const name of WORKER_STUBS) {
      expect(resolved.resolve.alias[`${name}$`]).toMatch(/stubs[\\/]unavailable\.ts$/)
    }
  })

  it("swaps undici and lottie-react on the server only, since the browser runs lottie", () => {
    expect(WORKER_SERVER_STUBS).toEqual(["undici", "lottie-react"])
    for (const name of WORKER_SERVER_STUBS) {
      expect(runWebpack(config, true).resolve.alias[`${name}$`]).toMatch(
        /stubs[\\/]unavailable\.ts$/,
      )
      expect(runWebpack(config, false).resolve.alias).not.toHaveProperty(`${name}$`)
    }
  })

  it("swaps the server's Sentry SDK for a stub, and keeps the browser's", () => {
    expect(runWebpack(config, true).resolve.alias["@sentry/nextjs$"]).toMatch(
      /stubs[\\/]sentry\.ts$/,
    )
    expect(runWebpack(config, false).resolve.alias).not.toHaveProperty("@sentry/nextjs$")
  })

  it("keeps pg external on the server, for OpenNext to bundle with workerd", () => {
    expect(runWebpack(config, true).externals).toEqual(["drizzle-kit", "pino", "pg"])
    expect(runWebpack(config, false).externals).not.toContain("pg")
  })

  it("swaps src/cloudflare/sharp.ts for the stub", () => {
    const [plugin] = runWebpack(config, true).plugins as NormalModuleReplacementPlugin[]
    expect(plugin).toBeInstanceOf(NormalModuleReplacementPlugin)
    expect(plugin!.pattern.test("/app/src/cloudflare/sharp.ts")).toBe(true)
    expect(plugin!.pattern.test("/app/src/utilities/sharp.ts")).toBe(false)
    expect(plugin!.replacement).toMatch(/stubs[\\/]unavailable\.ts$/)
  })
})
