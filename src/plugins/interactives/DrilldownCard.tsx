import React from "react"

import { DEFAULT_VIEWBOX, padViewBox } from "@/plugins/interactives/engine/geometry"
import type { DrilldownAsset } from "@/plugins/interactives/engine/types"
import {
  CARD_COLORS,
  CARD_PAD,
  CARD_SIZE,
  CardFrame,
} from "@/plugins/interactives/picture/CardFrame"
import { overviewSVG, pictureColor, regionShades } from "@/plugins/interactives/picture/overview"

/** Unshaded regions, and the swatch for a tie: the site's light border grey. */
const NEUTRAL = "#e5e5e5"
const MAP_HEIGHT = 372

const asOfDate = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/** The card's eyebrow: when upstream generated the data, as the page's header gives it. */
export const drilldownEyebrow = (generatedAt: string): string =>
  `INTERACTIVE · DATA AS OF ${asOfDate.format(new Date(generatedAt)).toUpperCase()}`

interface LegendEntry {
  label: string
  color: string
}

/**
 * The legend for the shading: each seat group that leads a region the map draws, in the
 * profile's order, then "Tied" when two groups lead one together. Regions with no shape on the
 * overview (a court with no territory) are left out, as nothing on the card shows them.
 */
export function drilldownLegend(overview: DrilldownAsset): LegendEntry[] {
  const drawn = new Set(
    overview.paths.flatMap((p) =>
      !p.id ? [] : p.parentId ? (p.inset ? [p.parentId] : []) : [p.id],
    ),
  )
  const shades = [...regionShades(overview)]
    .filter(([id]) => drawn.has(id))
    .map(([, shade]) => shade)
  const groups = overview.payload?.seats?.groups ?? []
  const entries = groups
    .filter((group) => shades.includes(group))
    .map((group) => ({ label: `Most seats: ${group.label}`, color: pictureColor(group.color) }))
  return shades.includes(null) ? [...entries, { label: "Tied", color: NEUTRAL }] : entries
}

/** The overview as an image `next/og` can draw, sized to fit the card's map area. */
export function overviewImage(overview: DrilldownAsset): {
  src: string
  width: number
  height: number
} {
  const [, , w, h] = padViewBox(overview.viewBox ?? DEFAULT_VIEWBOX)
  const width = Math.round(Math.min(CARD_SIZE.width - CARD_PAD * 2, (MAP_HEIGHT * w) / h))
  const height = Math.round((width * h) / w)
  const shades = regionShades(overview)
  const svg = overviewSVG({
    asset: overview,
    fill: (id) => {
      const shade = shades.get(id)
      return shade ? pictureColor(shade.color) : null
    },
    neutral: NEUTRAL,
    border: "#ffffff",
    width,
  })
  return { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width, height }
}

interface Props {
  title: string
  overview: DrilldownAsset
  /** When upstream generated the data (`ComposedOverview.generatedAt`). */
  generatedAt: string
  /** Who upstream is, for the footer. */
  sourceName: string
}

/**
 * A drilldown interactive as a link preview, in the whip count card's frame: the overview map
 * with each region shaded by the profile's own seat colours, the legend, and where the data
 * comes from. Drawn with `next/og`, so it is plain flexbox and inline styles.
 */
export function DrilldownCard({
  title,
  overview,
  generatedAt,
  sourceName,
}: Props): React.ReactElement {
  const map = overviewImage(overview)
  const legend = drilldownLegend(overview)
  return (
    <CardFrame eyebrow={drilldownEyebrow(generatedAt)} title={title}>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 16 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/og draws a plain img */}
        <img src={map.src} width={map.width} height={map.height} alt="" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: "auto",
          paddingBottom: 36,
          fontSize: 22,
          color: CARD_COLORS.quiet,
        }}
      >
        <div style={{ display: "flex", gap: 28 }}>
          {legend.map((entry) => (
            <div key={entry.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ width: 18, height: 18, borderRadius: 3, background: entry.color }} />
              <div style={{ display: "flex" }}>{entry.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex" }}>{`Data: ${sourceName}`}</div>
      </div>
    </CardFrame>
  )
}
