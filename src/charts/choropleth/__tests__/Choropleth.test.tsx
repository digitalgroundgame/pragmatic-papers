import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Choropleth } from "../Choropleth"
import { choroplethExample, choroplethPicture } from "../data"

describe("Choropleth", () => {
  it("names each region with its value and links the data's sources", () => {
    render(<Choropleth data={choroplethExample} />)
    expect(screen.getByText("Margins by district")).toBeInTheDocument()
    expect(screen.getByLabelText("District 4: R+21.0")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Example data" })).toHaveAttribute(
      "href",
      "https://example.com",
    )
  })

  it("shows a block's own sources in place of the data's", () => {
    render(
      <Choropleth
        data={choroplethExample}
        sources={[{ link: { type: "custom", url: "/articles/a", label: "Our count" } }]}
      />,
    )
    expect(screen.getByRole("link", { name: "Our count" })).toHaveAttribute("href", "/articles/a")
    expect(screen.queryByRole("link", { name: "Example data" })).not.toBeInTheDocument()
  })

  it("shades a region by the value given for it over the SVG's", () => {
    const [map] = choroplethExample.maps
    const data = {
      ...choroplethExample,
      maps: [{ ...map, regions: [{ regionId: "D-1", label: "District 1", value: 40 }] }],
    }
    render(<Choropleth data={data} />)
    expect(screen.getByLabelText("District 1: R+40.0")).toBeInTheDocument()
    expect(choroplethPicture(data)).toContain('d="M0 0H70V60H0Z" fill="#d81334"')
  })

  it("draws nothing without an SVG", () => {
    const data = { maps: [{ title: "Unloaded", svg: null }] }
    const { container } = render(<Choropleth data={data} />)
    expect(container).toBeEmptyDOMElement()
    expect(choroplethPicture(data)).toBeNull()
  })
})
