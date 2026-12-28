import React from "react"

import { Sources } from "@/charts/Sources"
import { BlockBoundary } from "@/components/BlockBoundary"
import { cn } from "@/utilities/utils"

import { getDivergingRedBlueLegend } from "./colorScale"
import { type ChoroplethData, colorScaleOf, resolveMaps } from "./data"
import { DownloadMapButton } from "./download/MapDownload"
import { InteractiveMapClient } from "./InteractiveMapClient.lazy"
import { Legend } from "./Legend"

type SourceRows = React.ComponentProps<typeof Sources>["sources"]

interface ChoroplethProps {
  data: ChoroplethData
  /** Shown in place of `data.sources`: a block's own link rows, which can point at site pages. */
  sources?: SourceRows
  className?: string
}

/** Maps with their title, legend and sources. Renders nothing when no map has an SVG. */
export function Choropleth({ data, sources, className }: ChoroplethProps): React.ReactNode {
  const maps = resolveMaps(data)
  if (maps.length === 0) return null

  const { title, layout = "row", colorBias } = data
  const scaleType = colorScaleOf(data)
  const legend = scaleType === "divergingRedBlue" ? getDivergingRedBlueLegend(colorBias) : null
  const rows: SourceRows =
    sources ??
    data.sources?.map(({ label, url }) => ({ link: { type: "custom", label, url, newTab: true } }))

  return (
    <figure
      data-interactive-map-block
      className={cn("not-prose my-8 flex flex-col gap-2 font-serif", className)}
    >
      {title && <figcaption className="text-center text-lg font-semibold">{title}</figcaption>}
      <BlockBoundary what="This map">
        <InteractiveMapClient
          layout={layout}
          maps={maps}
          download={{
            widgetTitle: title,
            scaleType,
            colorBias,
            sources: (rows ?? []).flatMap(({ link }) => (link?.label ? [link.label] : [])),
          }}
        >
          <Legend legend={legend} layout={layout} />
          <Sources
            sources={rows}
            colorBias={colorBias}
            action={
              <DownloadMapButton className="text-muted-foreground hover:text-foreground -mx-1.5" />
            }
          />
        </InteractiveMapClient>
      </BlockBoundary>
    </figure>
  )
}
