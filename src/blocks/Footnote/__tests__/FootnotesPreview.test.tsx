import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const form = vi.hoisted(() => ({ content: undefined as unknown, saved: undefined as unknown }))

vi.mock("@payloadcms/ui", () => ({
  useDocumentInfo: () => ({ data: { footnotes: form.saved } }),
  useFormFields: (select: (context: [Record<string, { value: unknown }>]) => unknown) =>
    select([{ content: { value: form.content } }]),
}))

import { FootnotesPreview } from "../FootnotesPreview"

const footnote = (fields: object) => ({
  type: "inlineBlock",
  version: 1,
  fields: { blockType: "footnote", ...fields },
})
const content = (...children: object[]) => ({
  root: { type: "root", children: [{ type: "paragraph", children }] },
})
const listed = () => screen.queryAllByRole("listitem").map((item) => item.textContent)

beforeEach(() => {
  form.content = undefined
  form.saved = undefined
})

afterEach(cleanup)

it("lists the editor's footnotes before they're saved, each once", () => {
  form.content = content(
    footnote({ id: "a", note: "First" }),
    footnote({ id: "b", note: "Second" }),
    footnote({ id: "c", note: "First", sourceId: "a" }),
  )
  const before = structuredClone(form.content)

  render(<FootnotesPreview />)

  expect(listed()).toEqual(["First", "Second"])
  // It's the form's own value, so changing it would change what's saved.
  expect(form.content).toEqual(before)
})

it("drops a footnote the editor no longer has, whatever was last saved", () => {
  form.saved = [{ note: "Removed" }]
  form.content = content()

  const { container } = render(<FootnotesPreview />)

  expect(container).toBeEmptyDOMElement()
})

it("lists the saved footnotes, with their links, while the form has no content", () => {
  form.saved = [
    { note: "Saved", attributionEnabled: true, link: { url: "https://example.com", newTab: true } },
  ]

  render(<FootnotesPreview />)

  expect(screen.getByRole("link", { name: "https://example.com" })).toHaveAttribute(
    "rel",
    expect.stringContaining("noopener"),
  )
})
