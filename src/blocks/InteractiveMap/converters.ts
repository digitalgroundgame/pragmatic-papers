import type { InteractiveMapBlock, Media } from "@/payload-types"
import { escapeHTML, type FeedContext } from "@/utilities/feedHTML"
import { absoluteURL } from "@/utilities/getURL"
import { isResolved } from "@/utilities/relationships"

import { STATIC_NEUTRAL } from "@/charts/choropleth/colorScale"
import { drawInteractiveMapSVG } from "@/charts/choropleth/draw"
import { resolveInlineSvgMap } from "@/charts/choropleth/inlineSvg"

const SITE_NAME = "The Pragmatic Papers"

/**
 * A link back to the page the map sits on: the map needs the site's script to
 * draw and its tooltips to read, which no feed reader runs.
 */
export const interactiveMapToHTML = (
  { widgetTitle }: Pick<InteractiveMapBlock, "widgetTitle">,
  { pageUrl }: Pick<FeedContext, "pageUrl">,
): string => {
  const title = widgetTitle ? `“${escapeHTML(widgetTitle)}” ` : ""
  return `<p><a href="${escapeHTML(pageUrl)}">View the interactive map ${title}on ${SITE_NAME} →</a></p>`
}

type MapFields = Pick<
  InteractiveMapBlock,
  "widgetTitle" | "layout" | "colorScale" | "colorBias" | "maps"
>

/** What the image says in words: the widget's title, or else its maps' titles. */
export const interactiveMapAlt = ({ widgetTitle, maps }: MapFields): string => {
  const titles = (maps ?? []).map(({ title }) => title?.trim()).filter(Boolean)
  const name = widgetTitle?.trim() || titles.join(", ")
  return name ? `Map: ${name}` : "Map"
}

/** A map block whose image the feed's query found (`attachMapImages`). */
export type InteractiveMapWithImage = InteractiveMapBlock & { feedImage?: Media | null }

/**
 * The map as a picture: the image rendered when the article was published, captioned with a
 * link to the interactive version. A map with no image yet gets `interactiveMapToHTML`'s link.
 * This only points at the stored image; it never draws one.
 */
export const interactiveMapToImage = (
  fields: InteractiveMapWithImage,
  context: Pick<FeedContext, "pageUrl" | "siteUrl">,
): string => {
  const image = fields.feedImage
  if (!isResolved(image) || !image.url) return interactiveMapToHTML(fields, context)

  const src = escapeHTML(absoluteURL(image.url, context.siteUrl))
  const alt = escapeHTML(image.alt || interactiveMapAlt(fields))
  const size = image.width && image.height ? ` width="${image.width}" height="${image.height}"` : ""
  const caption = `<a href="${escapeHTML(context.pageUrl)}">View the interactive version on ${SITE_NAME}</a>`
  return `<figure><img src="${src}" alt="${alt}"${size} /><figcaption>${caption}</figcaption></figure>`
}

/**
 * The block as one standalone SVG: its title, each map shaded as the page shades it
 * (`resolveInlineSvgMap`, the component's own resolver), and the legend, which a picture
 * needs since nobody can hover it. Colors are the light theme's, on white. Null when no map
 * has its SVG loaded. Plain markup with no stylesheet, so an image library can rasterize it.
 */
export const interactiveMapToSVG = (fields: MapFields): string | null => {
  const scaleType = fields.colorScale ?? "divergingRedBlue"
  const maps = (fields.maps ?? []).flatMap((map) => {
    const svg = isResolved(map.svgAsset) ? map.svgAsset.svgContent : null
    if (!svg) return []
    return [
      resolveInlineSvgMap({
        title: map.title,
        svg,
        dataAttribute: map.dataAttribute,
        overrides: map.overrides,
        scaleType,
        colorBias: fields.colorBias,
        invertColors: map.invertColors,
        neutralFill: STATIC_NEUTRAL,
      }),
    ]
  })
  if (maps.length === 0) return null
  return drawInteractiveMapSVG({ ...fields, scaleType, maps })
}
