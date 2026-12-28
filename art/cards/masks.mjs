// Draws the site's seal and postmark (src/components/Account/cardMarks.tsx) as the black
// shapes render.py presses, foils and inks. Run it again when a mark's drawing changes:
//   pnpm exec tsx art/cards/masks.mjs
import { readFileSync } from "node:fs"
import path from "node:path"

import { chromium } from "@playwright/test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { Postmark, Seal } from "../../src/components/Account/cardMarks.tsx"

const here = import.meta.dirname
const font = readFileSync(path.join(here, "../../public/fonts/Geist-latin.woff2")).toString(
  "base64",
)
const marks = [
  ["seal", Seal, 1120, 1120],
  ["postmark", Postmark, 1980, 912],
]

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
for (const [name, Mark, width, height] of marks) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.setContent(`<style>
    @font-face { font-family: Geist; src: url(data:font/woff2;base64,${font}); font-weight: 100 900 }
    body { margin: 0 }
    svg { display: block; width: 100%; height: 100vh }
    text { font-family: Geist; font-weight: 700; fill: currentColor }
  </style>${renderToStaticMarkup(createElement(Mark))}`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: path.join(here, "masks", `${name}.png`), omitBackground: true })
  await page.close()
}
await browser.close()
