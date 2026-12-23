import React from "react"

import { CARD_COLORS, CardFrame } from "@/charts/picture/CardFrame"

import { whipCountLayout, type Side } from "@/charts/whip-count/layout"
import { refusalForecastLine, type WhipCountData } from "@/charts/whip-count/model"
import { lightColor } from "@/charts/whip-count/picture"
import { countdownLine } from "@/charts/whip-count/countdownLine"
import { asOpened, updatedLine } from "./seo"

const { ink: INK, quiet: QUIET } = CARD_COLORS
// The forecast, lighter than the count it stands beside.
const FORECAST = "#737373"

interface Props {
  title: string
  data: WhipCountData
  now: Date
  /** When the count last changed, for the eyebrow (`updatedLine`). */
  updatedAt?: string
}

function SideCount({
  side,
  align,
}: {
  side: Side
  align: "flex-start" | "flex-end"
}): React.ReactElement {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align, flex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div
          style={{ width: 22, height: 22, borderRadius: 4, background: lightColor(side.color) }}
        />
        <div style={{ fontSize: 40, fontWeight: 700, color: INK }}>{side.candidate.name}</div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 132,
          fontWeight: 700,
          alignItems: "baseline",
          // The forecast sits inward of the count, so the big numbers hold the outer edges.
          flexDirection: align === "flex-end" ? "row-reverse" : "row",
          lineHeight: 1,
          marginTop: 6,
          color: INK,
        }}
      >
        <div style={{ display: "flex" }}>{side.backs}</div>
        {side.forecast && (
          <div style={{ display: "flex", fontSize: 64, color: FORECAST, margin: "0 16px" }}>
            {side.forecast.total}
          </div>
        )}
      </div>
      <div style={{ display: "flex", fontSize: 24, color: QUIET, marginTop: 6 }}>{side.detail}</div>
      {side.forecast && (
        <div style={{ display: "flex", fontSize: 20, color: FORECAST, marginTop: 4 }}>
          {refusalForecastLine(side.forecast)}
        </div>
      )}
    </div>
  )
}

/**
 * A whip count as a link preview: the two leading candidates set against each other with their
 * public backers, one tick a voter with the line to win, the countdown to the vote, and the
 * site's logo. Drawn with `next/og`, so it is plain flexbox and inline styles.
 */
export function WhipCountCard({ title, data, now, updatedAt }: Props): React.ReactElement {
  const { sides, ticks, majorityAt, winLine } = whipCountLayout(asOpened(data))
  const [first, second] = sides
  const countdown = countdownLine(data, now)

  return (
    <CardFrame eyebrow={updatedLine(data, updatedAt)} title={title}>
      {first && (
        <div style={{ display: "flex", alignItems: "flex-start", marginTop: 26 }}>
          <SideCount side={first} align="flex-start" />
          <div
            style={{
              display: "flex",
              fontSize: 36,
              fontWeight: 700,
              color: QUIET,
              padding: "0 24px",
              marginTop: 96,
            }}
          >
            vs
          </div>
          {second && <SideCount side={second} align="flex-end" />}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", marginTop: 28 }}>
        <div style={{ display: "flex", position: "relative", gap: 4, height: 44 }}>
          {ticks.map((tick) => (
            <div
              key={tick.member.name}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 3,
                background: lightColor(tick.paint.color),
                opacity: tick.paint.opacity,
              }}
            />
          ))}
          <div
            style={{
              position: "absolute",
              left: `${majorityAt * 100}%`,
              top: -10,
              width: 4,
              height: 64,
              marginLeft: -2,
              background: INK,
            }}
          />
        </div>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: "auto",
          paddingBottom: 40,
          fontSize: 24,
          color: QUIET,
        }}
      >
        <div style={{ display: "flex" }}>{winLine}</div>
        {countdown && (
          <div
            style={{
              display: "flex",
              background: INK,
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 26,
              padding: "10px 22px",
              borderRadius: 6,
            }}
          >
            {countdown}
          </div>
        )}
      </div>
    </CardFrame>
  )
}
