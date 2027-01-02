import type { StorybookConfig } from "@storybook/nextjs-vite"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { normalizePath, type Plugin } from "vite"

import { clientReactCompiler } from "../react-compiler.config.mts"

const dirname = path.dirname(fileURLToPath(import.meta.url))
// Vite's ids use "/" on every OS, so these do too.
const payloadClient = normalizePath(path.resolve(dirname, "../src/data/payload.ts"))
const payloadClientMock = normalizePath(path.resolve(dirname, "../src/stories/mocks/payload.ts"))
const withoutQuery = (id: string | undefined) => id?.split("?")[0]

/**
 * Every Payload query goes through getPayloadClient (`@/data/payload`); Storybook gets the
 * in-memory stand-in instead. Swapping it at resolve time, rather than with
 * `sb.mock`, also keeps Vite's dependency scan out of the Payload config and
 * the Node-only packages behind it.
 */
function mockPayload(): Plugin {
  return {
    name: "storybook-mock-payload",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!source.endsWith("data/payload") || withoutQuery(importer) === payloadClientMock)
        return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return withoutQuery(resolved?.id) === payloadClient ? payloadClientMock : null
    },
  }
}

/**
 * Storybook's Next framework aliases `react` to Next's own copy, file and all, so the
 * compiler's `react/compiler-runtime` import would resolve to a path inside that file. Point
 * it at the runtime beside that copy, ahead of the framework's aliases, so it shares the
 * React that renders the stories.
 */
function compilerRuntimeFromNextReact(): Plugin {
  const runtime = createRequire(import.meta.url).resolve(
    "next/dist/compiled/react/compiler-runtime",
  )
  return {
    name: "storybook-react-compiler-runtime",
    configResolved(config) {
      const alias = config.resolve.alias as { find: string | RegExp; replacement: string }[]
      alias.unshift({ find: /^react\/compiler-runtime$/, replacement: runtime })
    },
  }
}

/**
 * Server env the stories need. The built preview swaps `process.env` for an
 * empty object wherever it's read, so a story can't set one in `beforeEach`;
 * `define` bakes it in for the dev server, the build and the test runner alike.
 */
const storyEnv = {
  MERCH_SITE_URL: "https://shop.example.com/collections/pragmatic-papers",
  /** Set while the stories run as tests, which don't use the network. */
  STORIES_IN_TESTS: process.env.VITEST ?? "",
}

const config: StorybookConfig = {
  stories: ["../src/**/*.stories.@(ts|tsx)", "../src/**/*.mdx"],
  addons: [
    "@storybook/addon-docs",
    "@storybook/addon-a11y",
    "@storybook/addon-themes",
    "@storybook/addon-vitest",
  ],
  framework: {
    name: "@storybook/nextjs-vite",
    options: {},
  },
  staticDirs: [
    "../public",
    { from: "./assets", to: "/storybook-assets" },
    { from: "../src/endpoints/seed/fixtures", to: "/seed-fixtures" },
    // Help docs' pictures, for stories that show a doc as the admin does.
    { from: "../src/docs", to: "/docs-assets" },
  ],
  core: {
    disableTelemetry: true,
  },
  features: {
    experimentalRSC: true,
  },
  viteFinal: (viteConfig) => {
    viteConfig.plugins = [
      mockPayload(),
      ...(viteConfig.plugins ?? []),
      // The framework doesn't read `reactCompiler` from next.config.ts, so stories would
      // otherwise render components without the memoization next build gives them.
      clientReactCompiler(),
      compilerRuntimeFromNextReact(),
    ]
    viteConfig.define = {
      ...viteConfig.define,
      ...Object.fromEntries(
        Object.entries(storyEnv).map(([key, value]) => [
          `process.env.${key}`,
          JSON.stringify(value),
        ]),
      ),
    }
    return viteConfig
  },
}

export default config
