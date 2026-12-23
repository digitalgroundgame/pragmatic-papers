import type { PayloadRequest } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { dashboard } from "../config"
import { DEFAULT_LAYOUT, dashboardLayoutFor } from "../layout"

const user = (...roles: string[]) => ({ id: 1, roles }) as unknown as User

const slugs = (layout: { widgetSlug: string }[]) => layout.map((item) => item.widgetSlug)

describe("dashboardLayoutFor", () => {
  it.each(["writer", "narrator", "editor", "chief-editor"])(
    "starts a %s on their articles, above the collection cards",
    (role) => {
      expect(slugs(dashboardLayoutFor(user(role)))).toEqual(["my-articles", "collections"])
    },
  )

  it("gives an admin who isn't credited as an author the collection cards", () => {
    expect(slugs(dashboardLayoutFor(user("admin")))).toEqual(["collections"])
  })

  it("adds their articles for an admin who also writes", () => {
    expect(slugs(dashboardLayoutFor(user("admin", "writer")))).toEqual([
      "my-articles",
      "collections",
    ])
  })

  it.each([
    ["a member", user("member")],
    ["no one", null],
  ])("gives %s only the collection cards", (_, who) => {
    expect(slugs(dashboardLayoutFor(who))).toEqual(["collections"])
  })

  it("lays every widget full width", () => {
    expect(dashboardLayoutFor(user("writer")).every((item) => item.width === "full")).toBe(true)
  })
})

describe("dashboard.defaultLayout", () => {
  const requestAs = (who: User, staffDashboard: boolean, view?: string) => {
    const findGlobal = vi.fn(async () => ({ experiments: { staffDashboard } }))
    const find = vi.fn(async () => ({ docs: view ? [{ value: view }] : [] }))
    return {
      req: { user: who, payload: { findGlobal, find } } as unknown as PayloadRequest,
      findGlobal,
    }
  }
  const defaultLayout = dashboard.defaultLayout
  if (typeof defaultLayout !== "function") throw new Error("defaultLayout should be a function")

  it("keeps Payload's own layout while the experiment is off", async () => {
    const { req } = requestAs(user("writer"), false)
    expect(await defaultLayout({ req })).toEqual(DEFAULT_LAYOUT)
  })

  it("lays out by role once the experiment is on", async () => {
    const { req, findGlobal } = requestAs(user("writer"), true)
    expect(slugs(await defaultLayout({ req }))).toEqual(["my-articles", "collections"])
    expect(findGlobal).toHaveBeenCalledWith(expect.objectContaining({ slug: "site-settings", req }))
  })

  it("gives the collection cards to someone who switched to the classic view", async () => {
    const { req } = requestAs(user("writer"), true, "classic")
    expect(await defaultLayout({ req })).toEqual(DEFAULT_LAYOUT)
  })
})
