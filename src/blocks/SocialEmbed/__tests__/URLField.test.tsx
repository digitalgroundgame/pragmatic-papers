import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const field = vi.hoisted(() => ({ value: "" }))
vi.mock("@payloadcms/ui", () => ({ TextField: () => null, useField: () => field }))

import { URLField } from "../components/URLField"

const show = (value: string) => {
  field.value = value
  render(<URLField path="url" field={{ name: "url" }} />)
}

beforeEach(() => {
  field.value = ""
})

describe("URLField", () => {
  it("ticks a link that will embed", () => {
    show("https://www.youtube.com/shorts/abc")
    expect(screen.getByLabelText("Valid URL")).toBeInTheDocument()
  })

  it("crosses a link on a supported platform that won't embed", () => {
    show("https://www.reddit.com/r/a/s/AbC")
    expect(screen.getByLabelText("Invalid URL")).toBeInTheDocument()
  })

  it("marks nothing while empty", () => {
    show("")
    expect(screen.queryByLabelText(/URL/)).not.toBeInTheDocument()
  })
})
