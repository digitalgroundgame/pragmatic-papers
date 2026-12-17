import type { PayloadRequest, WidgetServerProps } from "payload"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MyArticlesWidget } from "../index"

const propsWith = (staffDashboard: boolean) => {
  const find = vi.fn(async () => ({
    docs: [
      { id: 3, title: "Volume 41 notes", updatedAt: "2026-12-01T00:00:00Z", _status: "draft" },
    ],
  }))
  const req = {
    user: { id: 1, roles: ["writer"] },
    payload: {
      config: { routes: { admin: "/admin" } },
      find,
      findGlobal: vi.fn(async () => ({ experiments: { staffDashboard } })),
    },
  } as unknown as PayloadRequest
  return { props: { req } as unknown as WidgetServerProps, find }
}

describe("MyArticlesWidget", () => {
  it("renders nothing, and reads nothing, while the experiment is off", async () => {
    const { props, find } = propsWith(false)
    expect(await MyArticlesWidget(props)).toBeNull()
    expect(find).not.toHaveBeenCalled()
  })

  it("lists the user's articles once it's on", async () => {
    const { props } = propsWith(true)
    render(await MyArticlesWidget(props))
    expect(screen.getByRole("link", { name: "Volume 41 notes" })).toHaveAttribute(
      "href",
      "/admin/collections/articles/3",
    )
  })
})
