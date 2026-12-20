import {
  fontFaces,
  logoMarkup,
  pictureFileName,
  saveSVGAsPNG,
  themePalette,
} from "@/plugins/interactives/picture/save"

import { drawInteractiveMapSVG, type MapDrawing } from "../converters"

type Download = Omit<MapDrawing, "footer" | "fontFaces" | "palette"> & {
  sources?: readonly string[]
  /**
   * The logo as the page draws it. Its colors, and the picture's, are the theme the page is
   * showing around it, so a reader in dark mode gets a dark picture.
   */
  logo: Element | null
}

/** Draws the map, with a footer naming its sources and the logo, and saves it as a PNG. */
export async function downloadMapImage({ sources, logo, ...drawing }: Download): Promise<void> {
  const palette = logo ? themePalette(logo) : undefined
  const svg = drawInteractiveMapSVG({
    ...drawing,
    palette,
    footer: { sources, logo: logoMarkup(logo, palette?.ink ?? "#171717") },
    fontFaces: await fontFaces(),
  })
  await saveSVGAsPNG(svg, pictureFileName(drawing.widgetTitle, "map"))
}
