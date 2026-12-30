import type { DisplaySchema } from "@/charts/display"

import { type ColorScaleType, STATIC_NEUTRAL } from "./colorScale"
import { drawInteractiveMapSVG } from "./draw"
import { resolveInlineSvgMap } from "./inlineSvg"
import type { RegionDatum, ResolvedMap } from "./types"

export interface ChoroplethMap {
  title?: string | null
  /** The SVG's markup. A map without it is left out. */
  svg?: string | null
  dataAttribute?: string | null
  regions?: RegionDatum[] | null
  invertColors?: boolean | null
}

/** What a choropleth draws. `choroplethSchema` describes each part. */
export interface ChoroplethData {
  title?: string | null
  layout?: "row" | "stacked"
  colorScale?: ColorScaleType
  colorBias?: number | null
  maps: ChoroplethMap[]
  sources?: { label: string; url: string }[]
}

export const choroplethSchema: DisplaySchema = {
  type: "object",
  additionalProperties: false,
  required: ["maps"],
  properties: {
    title: { type: "string", description: "A heading above the maps." },
    layout: {
      type: "string",
      enum: ["row", "stacked"],
      description: 'Several maps side by side ("row", the default) or in a grid ("stacked").',
    },
    colorScale: {
      type: "string",
      enum: ["divergingRedBlue", "perRegion"],
      description:
        '"divergingRedBlue" (the default) shades each region by its value, an election margin: positive is Republican, negative is Democratic. "perRegion" uses only the color given for each region.',
    },
    colorBias: {
      type: "number",
      description:
        "Above 1, small margins get stronger colors; below 1, only large margins do. The default, 1, leaves the scale as it is.",
    },
    maps: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["svg"],
        properties: {
          title: { type: "string", description: "A heading above this map." },
          svg: {
            type: "string",
            minLength: 1,
            description:
              "The map as SVG markup, already projected, with a viewBox. Each region is a <path> whose id names it.",
          },
          dataAttribute: {
            type: "string",
            description:
              'The attribute on each path that holds its value, such as "data-margin". Leave it out when "regions" gives the values.',
          },
          regions: {
            type: "array",
            description: "Values, names and colors by region, used over the SVG's own.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["regionId"],
              properties: {
                regionId: { type: "string", description: "The id of the region's path." },
                label: { type: "string", description: "The name readers see." },
                value: { type: "number" },
                color: { type: "string", description: "A CSS color, used over the color scale." },
              },
            },
          },
          invertColors: {
            type: "boolean",
            description: "Swap this map's red and blue.",
          },
        },
      },
    },
    sources: {
      type: "array",
      description: "Where the data comes from, listed under the maps.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "url"],
        properties: { label: { type: "string" }, url: { type: "string" } },
      },
    },
  },
}

export const choroplethExample: ChoroplethData = {
  title: "Margins by district",
  maps: [
    {
      title: "2026",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><path id="D-1" data-margin="-34" d="M0 0H70V60H0Z"/><path id="D-2" data-margin="-3.5" d="M70 0H200V40H70Z"/><path id="D-3" data-margin="8" d="M0 60H70V100H0Z"/><path id="D-4" data-margin="21" d="M70 40H200V100H70Z"/></svg>',
      dataAttribute: "data-margin",
      regions: [
        { regionId: "D-1", label: "District 1" },
        { regionId: "D-2", label: "District 2" },
        { regionId: "D-3", label: "District 3" },
        { regionId: "D-4", label: "District 4" },
      ],
    },
  ],
  sources: [{ label: "Example data", url: "https://example.com" }],
}

export const colorScaleOf = ({ colorScale }: ChoroplethData): ColorScaleType =>
  colorScale ?? "divergingRedBlue"

/** Each map with its regions shaded, leaving out those without an SVG. */
export function resolveMaps(data: ChoroplethData, neutralFill?: string): ResolvedMap[] {
  return data.maps.flatMap(({ svg, regions, ...map }) =>
    svg
      ? [
          resolveInlineSvgMap({
            ...map,
            svg,
            overrides: regions,
            scaleType: colorScaleOf(data),
            colorBias: data.colorBias,
            neutralFill,
          }),
        ]
      : [],
  )
}

/**
 * The maps as one standalone SVG: the title, each map shaded as the page shades it, and the
 * legend, which a picture needs since nobody can hover it. Colors are the light theme's, on
 * white. Null when no map has an SVG. Plain markup with no stylesheet, so an image library can
 * rasterize it.
 */
export function choroplethPicture(data: ChoroplethData): string | null {
  const maps = resolveMaps(data, STATIC_NEUTRAL)
  if (maps.length === 0) return null
  return drawInteractiveMapSVG({
    widgetTitle: data.title,
    layout: data.layout,
    scaleType: colorScaleOf(data),
    colorBias: data.colorBias,
    maps,
  })
}
