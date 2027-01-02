import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { rowLabel } from "../index"
import { FieldsRowLabel } from "../RowLabel"

const state = vi.hoisted(() => ({
  row: { data: {} as unknown, rowNumber: 1 },
}))

vi.mock("@payloadcms/ui", () => ({
  useRowLabel: () => state.row,
}))

describe("FieldsRowLabel", () => {
  it("numbers the row and joins what's in it", () => {
    state.row.data = { regionId: "CA-01", label: "Redding" }
    const { clientProps } = rowLabel("Override", [{ path: "regionId" }, { path: "label" }])
    const { container } = render(<FieldsRowLabel {...clientProps} />)
    expect(container).toHaveTextContent("Override 2 CA-01: Redding")
  })
})
