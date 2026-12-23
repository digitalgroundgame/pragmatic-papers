import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { field, form } = vi.hoisted(() => ({
  field: { value: false as boolean | undefined, setValue: vi.fn() },
  form: { addFieldRow: vi.fn(), removeFieldRow: vi.fn(), getDataByPath: vi.fn() },
}))

vi.mock("@payloadcms/ui", () => ({
  useField: () => field,
  useForm: () => form,
}))

import { AsideSourceToggle } from "../AsideSourceToggle"

const panels = [
  { source: "mostRead", title: null, name: "Most read this week" },
  { source: "topics", title: "Sections", name: "Sections" },
]

beforeEach(() => {
  vi.clearAllMocks()
  field.value = false
})
afterEach(cleanup)

describe("the note atop a topic's Aside tab", () => {
  it("starts the topic's own panels from the inherited ones", () => {
    render(<AsideSourceToggle panels={panels} from="page" pageHref={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Customize this topic's panels" }))
    expect(field.setValue).toHaveBeenCalledWith(true)
    expect(form.addFieldRow.mock.calls.map(([row]) => row)).toEqual([
      expect.objectContaining({
        path: "aside",
        blockType: "panel",
        rowIndex: 0,
        subFieldState: expect.objectContaining({
          source: expect.objectContaining({ value: "mostRead" }),
          title: expect.objectContaining({ value: null }),
        }),
      }),
      expect.objectContaining({
        rowIndex: 1,
        subFieldState: expect.objectContaining({
          source: expect.objectContaining({ value: "topics" }),
          title: expect.objectContaining({ value: "Sections" }),
        }),
      }),
    ])
  })

  it("goes back to the Topics page's panels, emptying the topic's own last to first", () => {
    field.value = true
    form.getDataByPath.mockReturnValue([{}, {}, {}])
    render(<AsideSourceToggle panels={panels} from="page" pageHref={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Use the Topics page's panels" }))
    expect(form.removeFieldRow.mock.calls.map(([row]) => row.rowIndex)).toEqual([2, 1, 0])
    expect(field.setValue).toHaveBeenCalledWith(false)
  })

  it("goes back cleanly when the topic's own list is already empty", () => {
    field.value = true
    form.getDataByPath.mockReturnValue(undefined)
    render(<AsideSourceToggle panels={panels} from="page" pageHref={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Use the Topics page's panels" }))
    expect(form.removeFieldRow).not.toHaveBeenCalled()
    expect(field.setValue).toHaveBeenCalledWith(false)
  })
})
