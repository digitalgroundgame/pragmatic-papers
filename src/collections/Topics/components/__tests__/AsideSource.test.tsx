import { render, screen } from "@testing-library/react"
import type { Payload, UIFieldServerProps } from "payload"
import { describe, expect, it, vi } from "vitest"

vi.mock("../AsideSourceToggle", () => ({
  AsideSourceToggle: (props: {
    panels: { name: string; source: string; title: string | null }[]
    from: string
    pageHref: string | null
  }) => <pre>{JSON.stringify(props)}</pre>,
}))

import { AsideSource } from "../AsideSource"

const withPages = (docs: unknown[]) =>
  ({ payload: { find: vi.fn(async () => ({ docs })) } as unknown as Payload }) as UIFieldServerProps

const propsOf = async (docs: unknown[]) => {
  render(await AsideSource(withPages(docs)))
  return JSON.parse(screen.getByText(/"from"/).textContent!)
}

describe("where a topic's panels come from", () => {
  it("is the published Topics page's template, with the editors' headings", async () => {
    const props = await propsOf([
      {
        id: 7,
        _status: "published",
        template: {
          aside: [
            { source: "mostRead", title: null },
            { source: "topics", title: "Sections" },
          ],
        },
      },
    ])
    expect(props).toEqual({
      from: "page",
      pageHref: "/admin/collections/pages/7",
      panels: [
        { source: "mostRead", title: null, name: "Most read this week" },
        { source: "topics", title: "Sections", name: "Sections" },
      ],
    })
  })

  it("is none when the published template is empty", async () => {
    const props = await propsOf([{ id: 7, _status: "published", template: {} }])
    expect(props.panels).toEqual([])
  })

  it("is the usual panels, without the '(topic pages)' note, until the page is published", async () => {
    const props = await propsOf([{ id: 7, _status: "draft", template: { aside: [] } }])
    expect(props.from).toBe("defaults")
    expect(props.pageHref).toBe("/admin/collections/pages/7")
    expect(props.panels.map((p: { name: string }) => p.name)).toEqual([
      "Most read this week",
      "Who writes on this",
      "Often paired with",
    ])
  })

  it("links nowhere before the Topics page exists", async () => {
    const props = await propsOf([])
    expect(props).toMatchObject({ from: "defaults", pageHref: null })
  })
})
