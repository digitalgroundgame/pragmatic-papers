import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SlotRowLabel } from "@/blocks/CollectionGrid/components/SlotRowLabel"

import { rowLabel } from "../index"
import { FieldsRowLabel } from "../RowLabel"

const state = vi.hoisted(() => ({
  row: { data: {} as unknown, rowNumber: 1 },
  layout: "euler-2" as string | undefined,
}))

vi.mock("@payloadcms/ui", () => ({
  useFormFields: (select: (context: [unknown]) => unknown) =>
    select([{ "layout.0.layout": { value: state.layout } }]),
  useRowLabel: () => state.row,
}))

beforeEach(() => {
  state.row = { data: {}, rowNumber: 1 }
  state.layout = "euler-2"
})

describe("FieldsRowLabel", () => {
  it("numbers the row and joins what's in it", () => {
    state.row.data = { regionId: "CA-01", label: "Redding" }
    const { clientProps } = rowLabel("Override", [{ path: "regionId" }, { path: "label" }])
    const { container } = render(<FieldsRowLabel {...clientProps} />)
    expect(container).toHaveTextContent("Override 2 CA-01: Redding")
  })
})

describe("SlotRowLabel", () => {
  const slotDescriptions = { "euler-2": ["Left", "Right"] }

  it("names the slot by its place, with its kicker when it has no title of its own", () => {
    state.row.data = { kicker: "Breaking", collection: { relationTo: "articles", value: 3 } }
    const { container } = render(
      <SlotRowLabel slotDescriptions={slotDescriptions} parentPath="layout.0" />,
    )
    expect(container).toHaveTextContent(/^Right Breaking$/)
  })

  it("prefers the slot's own title, and counts from one before a layout is chosen", () => {
    state.layout = undefined
    state.row.data = { overrideTitle: "Ours", kicker: "Breaking" }
    const { container } = render(
      <SlotRowLabel slotDescriptions={slotDescriptions} parentPath="layout.0" />,
    )
    expect(container).toHaveTextContent("Slot 2 Ours")
  })
})
