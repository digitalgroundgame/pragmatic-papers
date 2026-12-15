import { cleanup, render, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type FormFields = Record<string, { value?: unknown }>

let formFields: FormFields = {}
let label: string | undefined
const setValue = vi.fn((value: string) => {
  label = value
})

vi.mock("@payloadcms/ui", () => ({
  TextField: ({ path }: { path: string }) => (
    <input aria-label={path} readOnly value={label ?? ""} />
  ),
  useField: () => ({ value: label, setValue }),
  useFormFields: (selector: (state: [FormFields]) => unknown) => selector([formFields]),
  useConfig: () => ({
    config: { serverURL: "https://example.org", routes: { api: "/api" } },
    getEntityConfig: ({ collectionSlug }: { collectionSlug: string }) => ({
      admin: { useAsTitle: collectionSlug === "topics" ? "name" : "title" },
    }),
  }),
}))

const { LinkLabelField, referenceKey, siblingPath, splitKey } = await import("../LinkLabelField")

const PATH = "navItems.0.link.label"

function pick(relationTo: string, id: number, type = "reference"): void {
  formFields = {
    "navItems.0.link.type": { value: type },
    "navItems.0.link.reference": { value: { relationTo, value: id } },
  }
}

function renderField(): ReturnType<typeof render> {
  return render(
    <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
  )
}

describe("helpers", () => {
  it("finds a sibling field's path", () => {
    expect(siblingPath("navItems.0.link.label", "reference")).toBe("navItems.0.link.reference")
    expect(siblingPath("label", "reference")).toBe("reference")
  })

  it("keys a picked document, and nothing for an empty pick", () => {
    expect(referenceKey({ relationTo: "pages", value: 4 })).toBe("pages:4")
    expect(referenceKey({ relationTo: "pages", value: { id: 4 } })).toBe("pages:4")
    expect(referenceKey({ relationTo: "pages", value: null })).toBeNull()
    expect(referenceKey(undefined)).toBeNull()
  })

  it("splits a key back into its collection and id", () => {
    expect(splitKey("pages:4")).toEqual({ relationTo: "pages", id: "4" })
  })
})

describe("LinkLabelField", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock)
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    fetchMock.mockReset()
    setValue.mockClear()
    formFields = {}
    label = undefined
  })

  it("fills the label with the title of a newly picked document", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 7, title: "About us" }))
    const { rerender } = renderField()
    pick("pages", 7)
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )

    await waitFor(() => expect(setValue).toHaveBeenCalledWith("About us"))
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://example.org/api/pages/7?depth=0&draft=true&select[title]=true",
    )
  })

  it("reads a topic's name, its title field", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 2, name: "Elections" }))
    const { rerender } = renderField()
    pick("topics", 2)
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    await waitFor(() => expect(setValue).toHaveBeenCalledWith("Elections"))
  })

  it("leaves a saved link alone when the form opens", async () => {
    pick("pages", 7)
    renderField()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(setValue).not.toHaveBeenCalled()
  })

  it("replaces a label already there with the picked document's title", async () => {
    label = "Who we are"
    fetchMock.mockResolvedValue(Response.json({ id: 7, title: "About us" }))
    const { rerender } = renderField()
    pick("pages", 7)
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    await waitFor(() => expect(setValue).toHaveBeenCalledWith("About us"))
  })

  it("keeps a label typed while the title loads", async () => {
    let answer: ((response: Response) => void) | undefined
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => (answer = resolve)))
    const { rerender } = renderField()
    pick("pages", 7)
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    label = "Who we are"
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    answer?.(Response.json({ id: 7, title: "About us" }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(setValue).not.toHaveBeenCalled()
  })

  function titles(byPath: Record<string, string>): void {
    fetchMock.mockImplementation((url: string) => {
      const path = new URL(url).pathname.replace("/api/", "")
      const title = byPath[path]
      return Promise.resolve(Response.json({ title }))
    })
  }

  it("re-points a saved link's label, whatever it said", async () => {
    label = "Who we are"
    titles({ "pages/7": "About us", "pages/9": "Contact" })
    pick("pages", 7)
    const { rerender } = renderField()
    pick("pages", 9)
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    await waitFor(() => expect(setValue).toHaveBeenCalledWith("Contact"))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("keeps a typed label when the link switches to Custom URL and back", async () => {
    fetchMock.mockResolvedValue(Response.json({ id: 7, title: "About us" }))
    const { rerender } = renderField()
    const again = () =>
      rerender(
        <LinkLabelField
          path={PATH}
          field={{ name: "label", type: "text" } as never}
          schemaPath=""
        />,
      )
    pick("pages", 7)
    again()
    await waitFor(() => expect(setValue).toHaveBeenCalledWith("About us"))

    label = "Who we are"
    pick("pages", 7, "custom")
    again()
    pick("pages", 7)
    again()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(label).toBe("Who we are")
  })

  it("does nothing for a custom URL", async () => {
    const { rerender } = renderField()
    pick("pages", 7, "custom")
    rerender(
      <LinkLabelField path={PATH} field={{ name: "label", type: "text" } as never} schemaPath="" />,
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
