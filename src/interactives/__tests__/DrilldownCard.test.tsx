import { render } from "@testing-library/react"
import React from "react"
import { describe, expect, it } from "vitest"

import { composeOverview } from "../compose"
import { DrilldownCard, drilldownEyebrow, drilldownLegend, overviewImage } from "../DrilldownCard"
import { federalCourtsProfile } from "../federal-courts"
import data from "../federal-courts/fixtures/data.json"
import type { DrilldownData } from "../types"

const overview = composeOverview({
  presentation: federalCourtsProfile.presentation,
  geometry: await federalCourtsProfile.loadGeometry(),
  data: data as unknown as DrilldownData,
})

describe("DrilldownCard", () => {
  it("frames the shaded map with the title, the data's date, the legend and the source", () => {
    const { container } = render(
      <DrilldownCard
        title="Courts"
        overview={overview}
        generatedAt="2026-09-05T12:00:00Z"
        sourceName="court-tracker"
      />,
    )
    expect(container).toHaveTextContent("INTERACTIVE · DATA AS OF SEPTEMBER 5, 2026")
    expect(container).toHaveTextContent("Courts")
    expect(container).toHaveTextContent("Most seats: Republican-appointed")
    expect(container).toHaveTextContent("Data: court-tracker")
    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      expect.stringMatching(/^data:image\/svg\+xml;base64,/),
    )
  })

  it("names the date in UTC", () => {
    expect(drilldownEyebrow("2026-12-01T02:00:00Z")).toBe(
      "INTERACTIVE · DATA AS OF DECEMBER 1, 2026",
    )
  })

  it("lists the groups that lead somewhere in the profile's order, then any tie", () => {
    expect(drilldownLegend(overview)).toEqual([
      { label: "Most seats: Republican-appointed", color: "#e54858" },
      { label: "Most seats: Democratic-appointed", color: "#2c86ed" },
    ])
    const withRegions = (regions: { id: string; facts: Record<string, string> }[]) => ({
      ...overview,
      payload: { ...overview.payload!, regions },
    })
    // A drawn circuit that ties.
    expect(
      drilldownLegend(withRegions([{ id: "ca1", facts: { "seats-r": "2", "seats-d": "2" } }])),
    ).toEqual([{ label: "Tied", color: "#e5e5e5" }])
    // A court with no shape on the overview adds nothing, tied or not.
    expect(
      drilldownLegend(
        withRegions([
          { id: "ca1", facts: { "seats-r": "3", "seats-d": "2" } },
          { id: "cafc", facts: { "seats-r": "6", "seats-d": "6" } },
          { id: "scotus", facts: { "seats-r": "0", "seats-d": "9" } },
        ]),
      ),
    ).toEqual([{ label: "Most seats: Republican-appointed", color: "#e54858" }])
  })

  it("sizes the map to the card's map area, keeping its shape", () => {
    const { width, height, src } = overviewImage(overview)
    expect(height).toBeLessThanOrEqual(372)
    expect(width).toBeLessThanOrEqual(1088)
    const svg = Buffer.from(src.split(",")[1]!, "base64").toString()
    expect(svg).toContain('fill="#e54858"')
    expect(svg).toContain('fill="#2c86ed"')
  })
})
