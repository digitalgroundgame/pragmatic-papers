import type { InteractiveMapBlock, Media } from "@/payload-types"
import { escapeHTML, type FeedContext } from "@/utilities/feedHTML"
import { absoluteURL } from "@/utilities/getURL"
import { isResolved } from "@/utilities/relationships"

import { choroplethPicture } from "@/charts/choropleth/data"

import { type MapFields, toChoroplethData } from "./data"

/**
 * A link back to the page the map sits on: the map needs the site's script to
 * draw and its tooltips to read, which no feed reader runs.
 */
export const interactiveMapToHTML = (
  { widgetTitle }: Pick<InteractiveMapBlock, "widgetTitle">,
  { pageUrl, siteName }: Pick<FeedContext, "pageUrl" | "siteName">,
): string => {
  const title = widgetTitle ? `“${escapeHTML(widgetTitle)}” ` : ""
  return `<p><a href="${escapeHTML(pageUrl)}">View the interactive map ${title}on ${escapeHTML(siteName)} →</a></p>`
}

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
  context: Pick<FeedContext, "pageUrl" | "siteUrl" | "siteName">,
): string => {
  const image = fields.feedImage
  if (!isResolved(image) || !image.url) return interactiveMapToHTML(fields, context)

  const src = escapeHTML(absoluteURL(image.url, context.siteUrl))
  const alt = escapeHTML(image.alt || interactiveMapAlt(fields))
  const size = image.width && image.height ? ` width="${image.width}" height="${image.height}"` : ""
  const caption = `<a href="${escapeHTML(context.pageUrl)}">View the interactive version on ${escapeHTML(context.siteName)}</a>`
  return `<figure><img src="${src}" alt="${alt}"${size} /><figcaption>${caption}</figcaption></figure>`
}

/** The block as one standalone SVG, or null when no map has its SVG loaded. */
export const interactiveMapToSVG = (fields: MapFields): string | null =>
  choroplethPicture(toChoroplethData(fields))
