import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { RepoChanges } from "../components/RepoChanges"

vi.mock("@payloadcms/ui", () => ({
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
  useDocumentInfo: () => ({ id: 3 }),
}))

const changes = {
  since: "2026-12-27T08:00:00.000Z",
  diff: "@@ -1,1 +1,1 @@\n-Old line.\n+New line.",
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

describe("RepoChanges", () => {
  const fetchMock = vi.fn<typeof fetch>()
  beforeEach(() => vi.stubGlobal("fetch", fetchMock))
  afterEach(() => {
    vi.unstubAllGlobals()
    fetchMock.mockReset()
  })

  it("shows nothing when the repo hasn't changed the doc", async () => {
    fetchMock.mockResolvedValueOnce(json({ changes: null }))
    const { container } = render(<RepoChanges />)
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/docs/3/repo-changes", expect.anything()),
    )
    expect(container).toBeEmptyDOMElement()
  })

  it("shows the changes, and hides them once dismissed", async () => {
    fetchMock
      .mockResolvedValueOnce(json({ changes }))
      .mockResolvedValueOnce(json({ dismissed: true }))
    render(<RepoChanges />)
    expect(await screen.findByText("New line.", { exact: false })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }))
    await waitFor(() => expect(screen.queryByText("Repo updates")).not.toBeInTheDocument())
    expect(fetchMock).toHaveBeenLastCalledWith("/api/docs/3/repo-changes/dismiss", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diff: changes.diff }),
    })
  })

  it("shows the newer changes when a deploy changed them since the page loaded", async () => {
    const newer = { ...changes, diff: "@@ -1,1 +1,1 @@\n-Old line.\n+Newer line." }
    fetchMock
      .mockResolvedValueOnce(json({ changes }))
      .mockResolvedValueOnce(json({ error: "stale" }, 409))
      .mockResolvedValueOnce(json({ changes: newer }))
    render(<RepoChanges />)
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }))
    expect(await screen.findByText("Newer line.", { exact: false })).toBeInTheDocument()
    expect(screen.getByRole("alert")).toHaveTextContent("The repo changed this doc again.")
  })

  it("keeps the changes and says so when dismissing fails", async () => {
    fetchMock.mockResolvedValueOnce(json({ changes })).mockResolvedValueOnce(json({}, 500))
    render(<RepoChanges />)
    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't dismiss the changes.")
    expect(screen.getByText("Repo updates")).toBeInTheDocument()
  })
})
