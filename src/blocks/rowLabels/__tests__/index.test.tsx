import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const state = vi.hoisted(() => ({
  row: { data: {} as unknown, path: "layout.2", rowNumber: 2 },
  disabled: false,
  blockName: undefined as string | undefined,
  setValue: vi.fn(),
}))

vi.mock("@payloadcms/ui/elements/Pill", () => ({
  Pill: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}))
vi.mock("@payloadcms/ui", () => ({
  useField: ({ path }: { path: string }) => ({
    value: path === "layout.2.blockName" ? state.blockName : undefined,
    setValue: state.setValue,
  }),
  useForm: () => ({ disabled: state.disabled }),
  useRowLabel: () => state.row,
}))

const title = vi.hoisted(() => ({ value: "" as string | undefined }))
vi.mock("@/fields/rowLabel/useDocTitle", () => ({ useDocTitle: () => title.value }))

import { BlockRowLabel, ColumnRowLabel } from "../index"

beforeEach(() => {
  state.disabled = false
  state.blockName = undefined
  state.setValue.mockClear()
  state.row.data = { blockType: "newsletterSignup", heading: "Every volume" }
})

describe("BlockRowLabel", () => {
  it("shows the number and the block, and what it holds where a name would go", () => {
    render(<BlockRowLabel name="Newsletter Signup" />)
    expect(screen.getByText("03")).toBeInTheDocument()
    expect(screen.getByText("Newsletter Signup")).toBeInTheDocument()
    const box = screen.getByRole("textbox", { name: "Block name" })
    expect(box).toHaveValue("")
    expect(box).toHaveAttribute("placeholder", "Every volume")
  })

  it("saves a typed name", () => {
    render(<BlockRowLabel name="Newsletter Signup" />)
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Front door" } })
    expect(state.setValue).toHaveBeenCalledWith("Front door")
  })

  it("shows a name in place of the summary, locked on a read-only document", () => {
    state.disabled = true
    state.blockName = "Front door"
    render(<BlockRowLabel name="Newsletter Signup" />)
    expect(screen.getByRole("textbox")).toHaveValue("Front door")
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly")
  })

  it("invites a name when the block has nothing to say", () => {
    state.row.data = { blockType: "newsletterSignup" }
    render(<BlockRowLabel name="Newsletter Signup" />)
    expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", "Add a name")
  })
})

describe("a block that shows a document", () => {
  it("waits for the document's title rather than asking for a name", () => {
    state.row.data = { blockType: "mediaBlock", media: 1 }
    title.value = undefined
    const { rerender } = render(<BlockRowLabel name="Media" />)
    expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", " ")
    title.value = "march.jpg"
    rerender(<BlockRowLabel name="Media" />)
    expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", "march.jpg")
    title.value = ""
  })
})

describe("ColumnRowLabel", () => {
  it("numbers the column and says what's in it", () => {
    state.row.data = { size: "half" }
    const { container } = render(<ColumnRowLabel />)
    expect(container).toHaveTextContent("Column 3 Half: Empty")
  })
})
