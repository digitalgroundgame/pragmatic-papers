import { fireEvent, render, screen } from "@testing-library/react"
import type { ButtonHTMLAttributes } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { ReportBugTool } from "../ReportBugTool"

const card = (name: string, args: Record<string, unknown>) => ({
  type: "story",
  id: `card--${name.toLowerCase()}`,
  title: "Account/Card designs",
  name,
  initialArgs: { paper: "cream" },
  args,
})
const kraft = card("Kraft", { paper: "kraft" })
const cream = card("Cream", { paper: "cream" })
const docs = { type: "docs", id: "card--docs", title: "Account/Card designs", name: "Docs" }

let open: typeof docs | ReturnType<typeof card>
const all: Record<string, unknown> = Object.fromEntries(
  [docs, kraft, cream].map((entry) => [entry.id, entry]),
)

vi.mock("storybook/manager-api", () => ({
  useStorybookApi: () => ({
    getCurrentStoryData: () => open,
    getIndex: () => ({ entries: all }),
    getData: (id: string) => all[id],
    getStoryHrefs: (
      id: string,
      { viewMode = "story", queryParams }: { viewMode?: string; queryParams?: { args: string } },
    ) => ({ managerHref: `https://sb.test/${viewMode}/${id}?args=${queryParams?.args ?? ""}` }),
  }),
}))
vi.mock("storybook/theming", () => ({ styled: (component: unknown) => () => component }))
vi.mock("storybook/internal/components", () => ({
  Button: ({ onClick, children }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button onClick={onClick}>{children}</button>
  ),
}))

const opened = vi.spyOn(window, "open").mockReturnValue(null)
beforeEach(() => {
  opened.mockClear()
  document.body.replaceChildren()
})

function report(entry: typeof open) {
  open = entry
  render(<ReportBugTool />)
  fireEvent.click(screen.getByRole("button", { name: "Report a bug" }))
  return new URL(String(opened.mock.calls[0]![0])).searchParams
}

it("links a story with the settings it has now", () => {
  expect(report(kraft).get("url")).toBe("https://sb.test/story/card--kraft?args=paper:kraft")
})

it("links the docs page, and the one story on it that was changed", () => {
  const fields = report(docs)
  expect(fields.get("url")).toBe("https://sb.test/docs/card--docs?args=")
  expect(fields.get("steps")).toContain("https://sb.test/story/card--kraft?args=paper:kraft")
  expect(fields.get("steps")).not.toContain("card--cream")
})

it("finds the starting settings a docs page's toolbar isn't told", () => {
  const frame = document.body.appendChild(document.createElement("iframe"))
  frame.id = "storybook-preview-iframe"
  const starts = { paper: "cream", trim: "gold" }
  Object.assign(frame.contentWindow!, {
    __STORYBOOK_PREVIEW__: {
      storyStoreValue: {
        args: { initialArgsByStoryId: { "card--dealt": starts, "card--reset": starts } },
      },
    },
  })
  const untold = (name: string, args: Record<string, unknown>) => {
    const entry = { ...card(name, args), initialArgs: undefined }
    all[entry.id] = entry
  }
  untold("Dealt", { paper: "kraft", trim: "gold" })
  untold("Reset", starts)

  const steps = report(docs).get("steps")
  expect(steps).toContain("card--dealt?args=paper:kraft\n")
  expect(steps).not.toContain("card--reset")
})
