/**
 * The site's fonts for link preview cards: any `next/og` route passes `loadOgFonts()` as its
 * `fonts`. Coolify draws every card: list a new `next/og` route in `COOLIFY_ONLY`
 * (scripts/build-worker.mjs) and `ORIGIN_PATTERNS` (src/cloudflare/origin.ts), and in
 * `NOT_EDGE_CACHED` (next.config.ts) so it keeps its own `Cache-Control`.
 */
import { readFile } from "node:fs/promises"
import { join } from "node:path"

/** A font a link preview card draws with, as `next/og` takes it. */
export interface OgFont {
  name: string
  data: ArrayBuffer
  weight: 400 | 600 | 700
}

/**
 * The site's fonts in the weights cards use: Geist, and Libertinus Serif Bold for eyebrows.
 * Add a weight here only when a card draws with it, since each one ships in the Worker's
 * assets. FKScreamer stays off this list: its licence allows only the trimmed subset
 * `install-fonts.ts` makes, and these files are public.
 *
 * `file` is where the package keeps the TTF (`next/og` can't read woff2), which
 * `outputFileTracingIncludes` copies into every route of the Coolify build. The Worker has no
 * files to read, so `pnpm build:worker` copies each into its static assets at `asset` instead.
 */
export const OG_FONTS = [
  {
    name: "Geist",
    weight: 400,
    file: "node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf",
    asset: "/og-fonts/Geist-Regular.ttf",
  },
  {
    name: "Geist",
    weight: 600,
    file: "node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf",
    asset: "/og-fonts/Geist-SemiBold.ttf",
  },
  {
    name: "Geist",
    weight: 700,
    file: "node_modules/geist/dist/fonts/geist-sans/Geist-Bold.ttf",
    asset: "/og-fonts/Geist-Bold.ttf",
  },
  {
    name: "Libertinus Serif",
    weight: 700,
    file: "node_modules/@expo-google-fonts/libertinus-serif/700Bold/LibertinusSerif_700Bold.ttf",
    asset: "/og-fonts/LibertinusSerif-700Bold.ttf",
  },
] as const satisfies readonly {
  name: string
  weight: OgFont["weight"]
  file: string
  asset: string
}[]

interface Assets {
  fetch: (input: Request | URL | string) => Promise<Response>
}

/**
 * The Worker's static assets, from the context OpenNext's Worker entry puts on the global
 * scope for each request (what `getCloudflareContext()` reads). Undefined outside the Worker.
 */
function workerAssets(): Assets | undefined {
  const context = (globalThis as Record<symbol, { env?: { ASSETS?: Assets } } | undefined>)[
    Symbol.for("__cloudflare-context__")
  ]
  return context?.env?.ASSETS
}

const fromFile = async (file: string): Promise<ArrayBuffer> => {
  const bytes = await readFile(join(process.cwd(), file))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

const fromAssets = async (assets: Assets, path: string): Promise<ArrayBuffer> => {
  const response = await assets.fetch(new URL(path, "https://assets.local"))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response.arrayBuffer()
}

/**
 * The cards' fonts: read from the packages on Coolify, or from the Worker's static assets.
 * Undefined when neither has them, and `next/og` then draws everything in its own Geist
 * Regular.
 */
export async function loadOgFonts(): Promise<OgFont[] | undefined> {
  const load = async (read: (font: (typeof OG_FONTS)[number]) => Promise<ArrayBuffer>) =>
    Promise.all(
      OG_FONTS.map(async (font) => ({
        name: font.name,
        weight: font.weight,
        data: await read(font),
      })),
    )
  try {
    return await load((font) => fromFile(font.file))
  } catch {
    const assets = workerAssets()
    if (!assets) return undefined
    try {
      return await load((font) => fromAssets(assets, font.asset))
    } catch {
      return undefined
    }
  }
}
