import type { ChoroplethData } from "@/charts/choropleth/data"
import type { InteractiveMapBlock } from "@/payload-types"
import { isResolved } from "@/utilities/relationships"

export type MapFields = Pick<
  InteractiveMapBlock,
  "widgetTitle" | "layout" | "colorScale" | "colorBias" | "maps"
>

/**
 * The block's fields as the choropleth's data. A map whose asset wasn't loaded has no SVG, so
 * the choropleth leaves it out.
 */
export const toChoroplethData = ({
  widgetTitle,
  layout,
  colorScale,
  colorBias,
  maps,
}: MapFields): ChoroplethData => ({
  title: widgetTitle,
  layout,
  colorScale,
  colorBias,
  maps: (maps ?? []).map(({ title, svgAsset, dataAttribute, overrides, invertColors }) => ({
    title,
    svg: isResolved(svgAsset) ? svgAsset.svgContent : null,
    dataAttribute,
    regions: overrides,
    invertColors,
  })),
})
