import { render, screen } from "@testing-library/react"
import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SlotRowLabel } from "../SlotRowLabel"
import { SlotRowLabelText, type SlotStory } from "../SlotRowLabelText"

const state = vi.hoisted(() => ({
  data: {} as unknown,
  layout: "euler-2" as string | undefined,
  rows: [] as { id: string; lastRenderedPath?: string }[],
  dispatchFields: vi.fn(),
}))

vi.mock("@payloadcms/ui", () => ({
  useForm: () => ({
    dispatchFields: state.dispatchFields,
    getField: (path: string) => (path === "layout.0.slots" ? { rows: state.rows } : undefined),
  }),
  useFormFields: (select: (context: [unknown]) => unknown) =>
    select([
      { "layout.0.layout": { value: state.layout }, "layout.0.slots": { rows: state.rows } },
    ]),
  useRowLabel: () => ({ data: state.data, path: "layout.0.slots.1", rowNumber: 1 }),
}))

const slotDescriptions = { "euler-2": ["Left", "Right"] }
const docket: SlotStory = { relationTo: "articles", id: 3, title: "The docket" }
const holding = (relationTo: string, value: number): unknown => ({
  collection: { relationTo, value },
})

const show = (story?: SlotStory): HTMLElement =>
  render(
    <SlotRowLabelText slotDescriptions={slotDescriptions} parentPath="layout.0" story={story} />,
  ).container

beforeEach(() => {
  state.data = holding("articles", 3)
  state.layout = "euler-2"
  state.rows = [
    { id: "a", lastRenderedPath: "layout.0.slots.0" },
    { id: "b", lastRenderedPath: "layout.0.slots.1" },
  ]
  state.dispatchFields.mockClear()
})

describe("SlotRowLabelText", () => {
  it("names the slot by its place, with its story's title", () => {
    expect(show(docket)).toHaveTextContent(/^Right The docket$/)
    expect(state.dispatchFields).not.toHaveBeenCalled()
  })

  it("prefers the slot's own title, and counts from one before a layout is chosen", () => {
    state.layout = undefined
    state.data = { collection: { relationTo: "articles", value: 3 }, overrideTitle: "Ours" }
    expect(show(docket)).toHaveTextContent(/^Slot 2 Ours$/)
  })

  it("drops the old title and has only its own row drawn again when another story is picked", () => {
    state.data = holding("volumes", 3)
    expect(show(docket)).toHaveTextContent(/^Right$/)
    expect(state.dispatchFields).toHaveBeenCalledExactlyOnceWith({
      type: "UPDATE",
      path: "layout.0.slots",
      rows: [
        { id: "a", lastRenderedPath: "layout.0.slots.0" },
        { id: "b", lastRenderedPath: undefined },
      ],
    })
  })

  it("asks again when an answer to an earlier edit marks the row drawn", () => {
    state.data = holding("articles", 9)
    const label = (): React.ReactElement => (
      <SlotRowLabelText slotDescriptions={slotDescriptions} parentPath="layout.0" story={docket} />
    )
    const { rerender } = render(label())
    const drawn = state.rows
    state.rows = [{ id: "a" }, { id: "b" }]
    rerender(label())
    state.dispatchFields.mockClear()
    state.rows = drawn
    rerender(label())
    expect(state.dispatchFields).toHaveBeenCalledOnce()
  })

  it("leaves a row alone that the server is already due to draw", () => {
    state.data = holding("articles", 9)
    state.rows = [{ id: "a" }, { id: "b" }]
    show(docket)
    expect(state.dispatchFields).not.toHaveBeenCalled()
  })

  it("asks for nothing when the slot is emptied", () => {
    state.data = {}
    expect(show(docket)).toHaveTextContent(/^Right$/)
    expect(state.dispatchFields).not.toHaveBeenCalled()
  })
})

describe("SlotRowLabel", () => {
  const load = vi.fn()
  const draw = async (slots: unknown): Promise<void> => {
    render(
      await SlotRowLabel({
        req: { payloadDataLoader: { load } } as unknown as PayloadRequest,
        siblingData: { slots },
        slotDescriptions,
        parentPath: "layout.0",
        rowNumber: 2,
      }),
    )
  }

  beforeEach(() => load.mockReset().mockResolvedValue({ id: 3, title: "The docket" }))

  it("reads its own row's title with the editor's access", async () => {
    await draw([holding("articles", 1), holding("articles", 3)])
    expect(screen.getByText("The docket")).toBeInTheDocument()
    // The key's order: transaction, collection, id, depth, its depth now, two locales, overrideAccess
    const key = JSON.parse(load.mock.calls[0]![0] as string) as unknown[]
    expect(key.slice(1, 3)).toEqual(["articles", 3])
    expect(key[7]).toBe(false)
  })

  it("shows only the place for a story that's gone, without asking for it again", async () => {
    load.mockResolvedValue(null)
    await draw([undefined, holding("articles", 3)])
    expect(screen.getByText("Right")).toBeInTheDocument()
    expect(state.dispatchFields).not.toHaveBeenCalled()
  })

  it("looks nothing up for an empty slot", async () => {
    state.data = {}
    await draw([])
    expect(load).not.toHaveBeenCalled()
  })
})
