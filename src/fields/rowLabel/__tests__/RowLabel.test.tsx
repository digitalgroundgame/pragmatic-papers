import { render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { SlotRowLabel } from "@/blocks/CollectionGrid/components/SlotRowLabel"

import { rowLabel } from "../index"
import { FieldsRowLabel } from "../RowLabel"

const state = vi.hoisted(() => ({
  row: { data: {} as unknown, rowNumber: 1 },
  layout: "euler-2" as string | undefined,
}))

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ admin: { useAsTitle: "title" } }),
  }),
  useFormFields: (select: (context: [unknown]) => unknown) =>
    select([{ "layout.0.layout": { value: state.layout } }]),
  useRowLabel: () => state.row,
}))

const fetchMock = vi.fn()

beforeEach(() => {
  state.row = { data: {}, rowNumber: 1 }
  state.layout = "euler-2"
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ title: "The docket" }) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe("FieldsRowLabel", () => {
  it("numbers the row and joins what's in it, without fetching anything", () => {
    state.row.data = { regionId: "CA-01", label: "Redding" }
    const { clientProps } = rowLabel("Override", [{ path: "regionId" }, { path: "label" }])
    const { container } = render(<FieldsRowLabel {...clientProps} />)
    expect(container).toHaveTextContent("Override 2 CA-01: Redding")
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("fetches a document's title", async () => {
    state.row.data = { article: 7 }
    render(<FieldsRowLabel name="Rank" parts={[{ path: "article", relationTo: "articles" }]} />)
    expect(await screen.findByText("The docket")).toBeInTheDocument()
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/articles/7?depth=0&draft=true&select[title]=true",
    )
  })

  it("leaves a title out when the document can't be read", async () => {
    fetchMock.mockResolvedValue({ ok: false })
    state.row.data = { article: 7 }
    const { container } = render(
      <FieldsRowLabel name="Rank" parts={[{ path: "article", relationTo: "articles" }]} />,
    )
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(container).toHaveTextContent(/^Rank 2$/)
  })
})

describe("SlotRowLabel", () => {
  const slotDescriptions = { "euler-2": ["Left", "Right"] }

  it("names the slot by its place, with the story in it", async () => {
    state.row.data = { collection: { relationTo: "articles", value: 3 } }
    render(<SlotRowLabel slotDescriptions={slotDescriptions} parentPath="layout.0" />)
    expect(screen.getByText("Right")).toBeInTheDocument()
    expect(await screen.findByText("The docket")).toBeInTheDocument()
  })

  it("prefers the slot's own title, and counts from one before a layout is chosen", () => {
    state.layout = undefined
    state.row.data = { overrideTitle: "Ours", collection: { relationTo: "articles", value: 3 } }
    const { container } = render(
      <SlotRowLabel slotDescriptions={slotDescriptions} parentPath="layout.0" />,
    )
    expect(container).toHaveTextContent("Slot 2 Ours")
  })
})
