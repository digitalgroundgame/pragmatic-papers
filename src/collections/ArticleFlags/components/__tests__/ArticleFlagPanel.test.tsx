import { fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
  CheckboxInput: ({ id, label, checked, onToggle }: Record<string, never>) => (
    <label htmlFor={id}>
      <input id={id} type="checkbox" checked={checked} onChange={onToggle} />
      {label}
    </label>
  ),
  TextareaInput: ({ path, label, value, onChange }: Record<string, never>) => (
    <label htmlFor={path}>
      {label}
      <textarea id={path} value={value} onChange={onChange} />
    </label>
  ),
}))
vi.mock("@payloadcms/ui/elements/Button", () => ({
  Button: ({ children, disabled, onClick }: Record<string, never>) => (
    <button type="button" disabled={disabled} onClick={onClick}>
      {children}
    </button>
  ),
}))
vi.mock("@payloadcms/ui/elements/Pill", () => ({
  Pill: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

const { ArticleFlagPanel } = await import("../ArticleFlagPanel")

const fetchMock = vi.fn()
beforeEach(() => vi.stubGlobal("fetch", fetchMock))
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const answer = (body: object, status = 200) =>
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))

const person = (name: string) => ({
  name,
  initials: name.slice(0, 1),
  avatarUrl: null,
  role: { key: "editor", label: "Editor", edits: true },
})
const viewer = person("Edith")

const flag = {
  id: 9,
  reasons: ["seo" as const],
  note: null,
  createdAt: "2026-12-27T12:00:00.000Z",
  flaggedBy: person("Sam"),
}

const fillIn = (): void => {
  fireEvent.click(screen.getByRole("button", { name: "Flag for work" }))
  fireEvent.click(screen.getByRole("checkbox", { name: "Needs SEO" }))
  // Ticked by mistake, then unticked.
  fireEvent.click(screen.getByRole("checkbox", { name: "Other" }))
  fireEvent.click(screen.getByRole("checkbox", { name: "Other" }))
  fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: " Thin " } })
  fireEvent.click(screen.getByRole("button", { name: "Flag article" }))
}

describe("ArticleFlagPanel", () => {
  it("flags the article and shows the flag", async () => {
    answer({ doc: { ...flag, note: "Thin", flaggedBy: 1 } }, 201)
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={null} />)
    fillIn()

    expect(await screen.findByRole("article", { name: "Needs work" })).toHaveTextContent("Edith")
    expect(screen.getByText("Thin")).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags?depth=0")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ article: 5, reasons: ["seo"], note: "Thin" })
  })

  it("shows why the server refused, and keeps what was typed", async () => {
    answer({ errors: [{ message: "This article is already flagged." }] }, 409)
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={null} />)
    fillIn()
    expect(await screen.findByRole("alert")).toHaveTextContent("already flagged")
    expect(screen.getByRole("checkbox", { name: "Needs SEO" })).toBeChecked()
  })

  it("closes the form on Cancel", () => {
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Flag for work" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Flag for work" })).toBeInTheDocument()
  })

  it("marks the flag fixed", async () => {
    answer({ doc: { ...flag, status: "fixed" } })
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={flag} />)
    fireEvent.click(screen.getByRole("button", { name: "Mark fixed" }))
    expect(await screen.findByRole("button", { name: "Flag for work" })).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags/9?depth=0")
    expect(init).toMatchObject({ method: "PATCH", body: JSON.stringify({ status: "fixed" }) })
  })

  it("keeps the flag when the request never gets through", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"))
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={flag} />)
    fireEvent.click(screen.getByRole("button", { name: "Mark fixed" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again")
    expect(screen.getByRole("button", { name: "Mark fixed" })).toBeEnabled()
  })

  it("lets its writer say it's ready once, and leaves closing it to editors", async () => {
    answer({ doc: { ...flag, reply: "Done", readyAt: "2026-12-28T12:00:00.000Z", readyBy: 1 } })
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlag={flag} />)
    fireEvent.click(screen.getByRole("button", { name: "Ready for another look" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " Done " } })
    fireEvent.click(screen.getByRole("button", { name: "Tell an editor" }))

    const card = await screen.findByRole("article", { name: "Ready for another look" })
    expect(card).toHaveTextContent("Edith")
    expect(screen.getByText("Done")).toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags/9/ready")
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify({ reply: "Done" }) })
  })

  it("keeps the role badge, a div, out of any paragraph", () => {
    const { container } = render(
      <ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlag={flag} />,
    )
    expect(screen.getByText("Editor")).toBeInTheDocument()
    expect(container.querySelector("p div")).not.toBeInTheDocument()
  })

  it("goes back from the reply without sending it", () => {
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlag={flag} />)
    fireEvent.click(screen.getByRole("button", { name: "Ready for another look" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Ready for another look" })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows a writer who asked for help their flag, not the reply form", async () => {
    answer({ doc: { ...flag, flaggedBy: 1 } }, 201)
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlag={null} />)
    fireEvent.click(screen.getByRole("button", { name: "Ask for help" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Needs SEO" }))
    fireEvent.click(screen.getByRole("button", { name: "Ask for help" }))
    expect(await screen.findByRole("article", { name: "Needs work" })).toHaveTextContent("Edith")
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })
})
