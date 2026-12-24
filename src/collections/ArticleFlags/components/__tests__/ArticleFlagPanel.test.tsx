import { fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { FlagMessage, FlagView } from "../../view"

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
vi.mock("@payloadcms/ui/elements/Tooltip", () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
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

const flag: FlagView = {
  id: 9,
  status: "open",
  waitingOn: "writers",
  reasons: ["seo"],
  note: null,
  createdAt: "2026-12-27T12:00:00.000Z",
  flaggedBy: person("Sam"),
  messages: [],
}
const ready: FlagMessage = {
  kind: "ready",
  body: "Done",
  by: person("Pat"),
  at: "2026-12-28T12:00:00.000Z",
}
const OPEN = "Needs SEO, open"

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
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[]} />)
    fillIn()

    expect(await screen.findByRole("article", { name: OPEN })).toHaveTextContent("Edith")
    expect(screen.getByText("Thin")).toBeInTheDocument()
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags?depth=0")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual({ article: 5, reasons: ["seo"], note: "Thin" })
  })

  it("shows why the server refused, and keeps what was typed", async () => {
    answer({ errors: [{ message: "Tick a reason." }] }, 400)
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[]} />)
    fillIn()
    expect(await screen.findByRole("alert")).toHaveTextContent("Tick a reason")
    expect(screen.getByRole("checkbox", { name: "Needs SEO" })).toBeChecked()
  })

  it("closes the form on Cancel", () => {
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[]} />)
    fireEvent.click(screen.getByRole("button", { name: "Flag for work" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Flag for work" })).toBeInTheDocument()
  })

  it("folds away the flag it marks fixed, and leaves the others open", async () => {
    answer({ doc: { ...flag, status: "fixed", fixedAt: "2026-12-28T12:00:00.000Z" } })
    const other: FlagView = { ...flag, id: 10, reasons: ["hero"] }
    render(
      <ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[other, flag]} />,
    )
    const card = screen.getByRole("article", { name: OPEN })
    fireEvent.click(within(card).getByRole("button", { name: "Mark fixed" }))
    expect(await screen.findByText("1 fixed")).toBeInTheDocument()
    expect(screen.getByText(/fixed December 28, 2026/)).not.toBeVisible()
    expect(screen.getAllByRole("article")).toEqual([
      screen.getByRole("article", { name: "Needs hero, open" }),
    ])
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags/9?depth=0")
    expect(init).toMatchObject({ method: "PATCH", body: JSON.stringify({ status: "fixed" }) })
  })

  it("keeps the flag when the request never gets through", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"))
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[flag]} />)
    fireEvent.click(screen.getByRole("button", { name: "Mark fixed" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again")
    expect(screen.getByRole("button", { name: "Mark fixed" })).toBeEnabled()
  })

  it("lets its writer say it's ready once a round, and leaves closing it to editors", async () => {
    answer({ doc: { ...flag, waitingOn: "editor", messages: [{ ...ready, by: 1 }] } })
    render(
      <ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlags={[flag]} />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Ready for another look" }))
    fireEvent.change(screen.getByRole("textbox"), { target: { value: " Done " } })
    fireEvent.click(screen.getByRole("button", { name: "Tell an editor" }))

    expect(await screen.findByText("Done", { selector: "p" })).toBeInTheDocument()
    expect(screen.getAllByRole("listitem")[1]).toHaveTextContent(/Edith.*Ready for another look/)
    expect(screen.getAllByRole("button")).toEqual([
      screen.getByRole("button", { name: "Ask for help" }),
    ])
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/article-flags/9/messages")
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify({ body: "Done" }) })
  })

  it("lets an editor send it back only with what's missing, then waits on its writers", async () => {
    const back = { kind: "not-yet", body: "Longer", by: 1, at: "2026-12-29T12:00:00.000Z" }
    answer({ doc: { ...flag, waitingOn: "writers", messages: [ready, back] } })
    const waiting: FlagView = { ...flag, waitingOn: "editor", messages: [ready] }
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[waiting]} />)
    fireEvent.click(screen.getByRole("button", { name: "Not yet" }))
    expect(screen.getByRole("button", { name: "Tell its writers" })).toBeDisabled()
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Longer" } })
    fireEvent.click(screen.getByRole("button", { name: "Tell its writers" }))

    expect(await screen.findByText("Longer", { selector: "p" })).toBeInTheDocument()
    expect(screen.getByText("Longer")).toBeVisible()
    expect(screen.getByText("1 earlier reply")).toBeInTheDocument()
    expect(screen.getByText("Done")).not.toBeVisible()
    expect(screen.queryByRole("button", { name: "Not yet" })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Mark fixed" })).toBeInTheDocument()
  })

  it("lets its writer answer again when an editor reopens it", () => {
    const reopened: FlagView = { ...flag, messages: [ready] }
    render(
      <ArticleFlagPanel
        viewer={viewer}
        articleId={5}
        canManage={false}
        initialFlags={[reopened]}
      />,
    )
    expect(screen.getByRole("button", { name: "Ready for another look" })).toBeInTheDocument()
  })

  it("lets an editor reply to a writer who asked for help", () => {
    const asked: FlagView = { ...flag, waitingOn: "editor" }
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[asked]} />)
    expect(screen.getByRole("button", { name: "Reply" })).toBeInTheDocument()
  })

  it("shows a role as an icon, named on hover and focus", () => {
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage initialFlags={[flag]} />)
    const icon = screen.getByRole("img", { name: "Editor" })
    expect(screen.queryByText("Editor")).not.toBeInTheDocument()
    fireEvent.mouseEnter(icon)
    expect(screen.getByText("Editor")).toBeInTheDocument()
    fireEvent.mouseLeave(icon)
    expect(screen.queryByText("Editor")).not.toBeInTheDocument()
    fireEvent.focus(icon)
    expect(screen.getByText("Editor")).toBeInTheDocument()
    fireEvent.blur(icon)
    expect(screen.queryByText("Editor")).not.toBeInTheDocument()
  })

  it("goes back from the reply without sending it", () => {
    render(
      <ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlags={[flag]} />,
    )
    fireEvent.click(screen.getByRole("button", { name: "Ready for another look" }))
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("button", { name: "Ready for another look" })).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows a writer who asked for help their flag, not the reply form", async () => {
    answer({ doc: { ...flag, flaggedBy: 1 } }, 201)
    render(<ArticleFlagPanel viewer={viewer} articleId={5} canManage={false} initialFlags={[]} />)
    fireEvent.click(screen.getByRole("button", { name: "Ask for help" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "Needs SEO" }))
    fireEvent.click(screen.getByRole("button", { name: "Ask for help" }))
    expect(await screen.findByRole("article", { name: OPEN })).toHaveTextContent("Edith")
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
  })
})
