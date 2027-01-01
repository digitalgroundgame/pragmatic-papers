import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  row: { data: {} as unknown, path: "layout.2", rowNumber: 2 },
  hasSavePermission: true,
}))

vi.mock("@payloadcms/ui", () => ({
  Pill: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  SectionTitle: ({ path, readOnly }: { path: string; readOnly: boolean }) => (
    <input aria-label={path} readOnly={readOnly} />
  ),
  useDocumentInfo: () => ({ hasSavePermission: state.hasSavePermission }),
  useRowLabel: () => state.row,
}))

import { BlockRowLabel, ColumnRowLabel } from "../index"

beforeEach(() => {
  state.hasSavePermission = true
})

describe("BlockRowLabel", () => {
  it("shows the number, the block's name, its name box and what it holds", () => {
    state.row.data = { blockType: "newsletterSignup", heading: "Every volume" }
    render(<BlockRowLabel name="Newsletter Signup" />)
    expect(screen.getByText("03")).toBeInTheDocument()
    expect(screen.getByText("Newsletter Signup")).toBeInTheDocument()
    expect(screen.getByText("Every volume")).toBeInTheDocument()
    const box = screen.getByLabelText("layout.2.blockName")
    expect(box).not.toHaveAttribute("readonly")
    expect(box.parentElement).toHaveAttribute("data-empty", "true")
  })

  it("keeps a typed name, and locks it for someone who can't save", () => {
    state.hasSavePermission = false
    state.row.data = { blockType: "newsletterSignup", blockName: "Front door" }
    render(<BlockRowLabel name="Newsletter Signup" />)
    const box = screen.getByLabelText("layout.2.blockName")
    expect(box).toHaveAttribute("readonly")
    expect(box.parentElement).toHaveAttribute("data-empty", "false")
  })
})

describe("ColumnRowLabel", () => {
  it("numbers the column and says what's in it", () => {
    state.row.data = { size: "half" }
    const { container } = render(<ColumnRowLabel />)
    expect(container).toHaveTextContent("Column 3 Half: Empty")
  })
})
