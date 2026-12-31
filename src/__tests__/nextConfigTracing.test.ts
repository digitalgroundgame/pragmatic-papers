// @vitest-environment node
import path from "node:path"

import { describe, expect, it } from "vitest"

import nextConfig from "../../next.config"
import { OG_FONTS } from "../app/(frontend)/ogFonts"
import { DEMO_AVATARS_DIR } from "../endpoints/seed/demoAvatars"

describe("outputFileTracingIncludes", () => {
  it("copies the link preview card's fonts for every route, so a new next/og route needs no line", () => {
    // `/**` matches every route's path; a key naming one route would leave the next card
    // without its fonts on Coolify.
    expect(nextConfig.outputFileTracingIncludes?.["/**"]).toEqual(
      expect.arrayContaining(OG_FONTS.map((font) => `./${font.file}`)),
    )
    const elsewhere = Object.entries(nextConfig.outputFileTracingIncludes ?? {})
      .filter(([glob]) => glob !== "/**")
      .flatMap(([, files]) => files)
    expect(elsewhere.filter((file) => file.endsWith(".ttf"))).toEqual([])
  })

  it("copies the demo avatars from the folder the upload reads", () => {
    const folder = path.relative(process.cwd(), DEMO_AVATARS_DIR).split(path.sep).join("/")
    expect(nextConfig.outputFileTracingIncludes?.["/**"]).toContain(`./${folder}/*.svg`)
  })
})
