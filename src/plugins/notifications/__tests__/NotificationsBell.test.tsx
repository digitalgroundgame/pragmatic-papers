import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import type { Payload, ServerProps } from "payload"
import type React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { setPreference } = vi.hoisted(() => ({ setPreference: vi.fn() }))
vi.mock("@payloadcms/ui", async () => ({
  CheckboxInput: (await import("@payloadcms/ui/fields/Checkbox")).CheckboxInput,
  usePreferences: () => ({ setPreference }),
}))

import { NotificationsBell } from "../NotificationsBell"
import type { NotificationSource } from "../types"

const user = { id: 7, collection: "users", createdAt: "2026-01-01T00:00:00.000Z", roles: [] }

const source = (slug: string, titles: string[], index = true): NotificationSource => ({
  type: { slug, label: slug === "docs" ? "Docs" : "Published", description: `${slug} things` },
  ...(index ? { index: { label: `All ${slug}`, href: `/${slug}` } } : {}),
  itemsFor: vi.fn(async () =>
    titles.map((title, i) => ({
      id: `${slug}-${i}`,
      title,
      href: `/${slug}/${i}`,
      date: `2026-10-${String(18 - i).padStart(2, "0")}`,
    })),
  ),
})

const fakePayload = (
  sources: NotificationSource[],
  preference?: unknown,
  enabled?: () => Promise<boolean>,
) => {
  const find = vi.fn(async () => ({ docs: preference ? [{ value: preference }] : [] }))
  const payload = {
    config: { custom: { notifications: { sources, enabled } } },
    find,
    logger: { error: vi.fn() },
  } as unknown as Payload
  return { payload, find }
}

const renderBell = async (payload: Payload, withUser = true) => {
  const node = await NotificationsBell({
    payload,
    user: withUser ? user : undefined,
  } as unknown as ServerProps)
  return render(node as React.ReactElement)
}

const openMenu = () => fireEvent.click(screen.getByRole("button", { name: /^Notifications/ }))

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe("NotificationsBell", () => {
  it("renders nothing without a user or without sources", async () => {
    const { payload } = fakePayload([source("docs", ["Alpha"])])
    expect(await NotificationsBell({ payload } as unknown as ServerProps)).toBeNull()
    const empty = fakePayload([]).payload
    expect(await NotificationsBell({ payload: empty, user } as unknown as ServerProps)).toBeNull()
  })

  it("renders nothing while switched off, without asking its sources", async () => {
    const docs = source("docs", ["Alpha"])
    const { payload, find } = fakePayload([docs], undefined, async () => false)
    expect(await NotificationsBell({ payload, user } as unknown as ServerProps)).toBeNull()
    expect(docs.itemsFor).not.toHaveBeenCalled()
    expect(find).not.toHaveBeenCalled()
  })

  it("shows while switched on", async () => {
    const { payload } = fakePayload([source("docs", ["Alpha"])], undefined, async () => true)
    await renderBell(payload)
    expect(screen.getByRole("button", { name: /^Notifications/ })).toBeInTheDocument()
  })

  it("counts what the user hasn't read, from their saved preference", async () => {
    const docs = source("docs", ["Alpha", "Beta", "Gamma"])
    const { payload, find } = fakePayload([docs], { read: ["docs:docs-0"], muted: [] })
    await renderBell(payload)
    expect(docs.itemsFor).toHaveBeenCalledWith({ payload, user })
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "payload-preferences",
        where: {
          and: [
            { key: { equals: "notifications" } },
            { "user.relationTo": { equals: "users" } },
            { "user.value": { equals: 7 } },
          ],
        },
      }),
    )
    expect(screen.getByRole("button", { name: "Notifications, 2 unread" })).toBeInTheDocument()
  })

  it("shows at most eight of each type", async () => {
    const titles = Array.from({ length: 12 }, (_, i) => `Doc ${i}`)
    await renderBell(fakePayload([source("docs", titles)]).payload)
    openMenu()
    expect(await screen.findAllByRole("listitem")).toHaveLength(8)
  })

  it("leaves out a source that fails, and logs it", async () => {
    const broken = source("published", [])
    vi.mocked(broken.itemsFor).mockRejectedValue(new Error("boom"))
    const { payload } = fakePayload([source("docs", ["Alpha"]), broken])
    await renderBell(payload)
    expect(payload.logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ type: "published" }),
      "A notification source failed",
    )
    expect(screen.getByRole("button", { name: "Notifications, 1 unread" })).toBeInTheDocument()
  })

  it("leaves a switched-off source out, items, index link and all", async () => {
    const published = { ...source("published", ["Published one"]), enabled: async () => false }
    const { payload } = fakePayload([source("docs", ["Alpha"]), published])
    await renderBell(payload)
    openMenu()
    const menu = await screen.findByRole("dialog")
    expect(within(menu).getByRole("link", { name: /^Alpha/ })).toBeInTheDocument()
    expect(within(menu).queryByRole("link", { name: "All published" })).not.toBeInTheDocument()
    expect(published.itemsFor).not.toHaveBeenCalled()
  })

  it("asks a source whether it's on for this user", async () => {
    const docs = { ...source("docs", ["Alpha"]), enabled: vi.fn(async () => true) }
    const { payload } = fakePayload([docs])
    await renderBell(payload)
    expect(docs.enabled).toHaveBeenCalledWith(payload, user)
  })

  it("renders nothing when every source is switched off", async () => {
    const docs = { ...source("docs", ["Alpha"]), enabled: async () => false }
    const { payload } = fakePayload([docs])
    expect(await NotificationsBell({ payload, user } as unknown as ServerProps)).toBeNull()
  })

  it("leaves a muted type's items and index link out", async () => {
    const { payload } = fakePayload(
      [source("docs", ["Alpha"]), source("published", ["Published one"])],
      {
        read: [],
        muted: ["published"],
      },
    )
    await renderBell(payload)
    openMenu()
    const menu = await screen.findByRole("dialog")
    expect(within(menu).getByRole("link", { name: /^Alpha/ })).toBeInTheDocument()
    expect(within(menu).queryByRole("link", { name: /^Published one/ })).not.toBeInTheDocument()
    expect(within(menu).queryByRole("link", { name: "All published" })).not.toBeInTheDocument()
    expect(within(menu).getByRole("link", { name: "All docs" })).toBeInTheDocument()
  })

  it("saves an opened item as read", async () => {
    await renderBell(fakePayload([source("docs", ["Alpha", "Beta"])]).payload)
    openMenu()
    fireEvent.click(await screen.findByRole("link", { name: /^Alpha/ }))
    expect(setPreference).toHaveBeenCalledWith("notifications", {
      read: ["docs:docs-0"],
      muted: [],
      cleared: [],
    })
    expect(screen.getByRole("button", { name: "Notifications, 1 unread" })).toBeInTheDocument()
  })

  it("offers Show me beside Read more on an item with a tour, and saves either as read", async () => {
    const tours = source("docs", ["Alpha", "Beta"])
    vi.mocked(tours.itemsFor).mockResolvedValue([
      { id: "a", title: "Alpha", href: "/docs/a", date: "2026-10-18", showMe: "/admin?tour=a" },
      { id: "b", title: "Beta", href: "/docs/b", date: "2026-10-17", showMe: "/admin?tour=b" },
    ])
    await renderBell(fakePayload([tours]).payload)
    openMenu()

    const showMe = await screen.findByRole("link", { name: "Show me: Alpha" })
    expect(showMe).toHaveAttribute("href", "/admin?tour=a")
    expect(showMe).not.toHaveAttribute("target")
    fireEvent.click(showMe)
    expect(setPreference).toHaveBeenLastCalledWith("notifications", {
      read: ["docs:a"],
      muted: [],
      cleared: [],
    })

    const readMore = screen.getByRole("link", { name: "Read more: Beta" })
    expect(readMore).toHaveAttribute("target", "_blank")
    fireEvent.click(readMore)
    expect(setPreference).toHaveBeenLastCalledWith("notifications", {
      read: ["docs:a", "docs:b"],
      muted: [],
      cleared: [],
    })
  })

  it("saves everything as read at once", async () => {
    await renderBell(fakePayload([source("docs", ["Alpha", "Beta"])]).payload)
    openMenu()
    fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }))
    expect(setPreference).toHaveBeenCalledWith("notifications", {
      read: ["docs:docs-0", "docs:docs-1"],
      muted: [],
      cleared: [],
    })
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument()
  })

  it("doesn't save again when an opened item was already read", async () => {
    const { payload } = fakePayload([source("docs", ["Alpha"])], {
      read: ["docs:docs-0"],
      muted: [],
    })
    await renderBell(payload)
    openMenu()
    fireEvent.click(await screen.findByRole("link", { name: /^Alpha/ }))
    expect(setPreference).not.toHaveBeenCalled()
  })

  it("saves a type muted from the settings", async () => {
    await renderBell(
      fakePayload([source("docs", ["Alpha"]), source("published", [], false)]).payload,
    )
    openMenu()
    fireEvent.click(await screen.findByRole("button", { name: "Notification settings" }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Docs/ }))
    expect(setPreference).toHaveBeenCalledWith("notifications", {
      read: [],
      muted: ["docs"],
      cleared: [],
    })
  })

  it("saves a muted type turned back on", async () => {
    await renderBell(
      fakePayload([source("docs", ["Alpha"]), source("published", [], false)], {
        read: [],
        muted: ["docs", "published"],
      }).payload,
    )
    openMenu()
    fireEvent.click(await screen.findByRole("button", { name: "Notification settings" }))
    fireEvent.click(screen.getByRole("checkbox", { name: /Docs/ }))
    expect(setPreference).toHaveBeenCalledWith("notifications", {
      read: [],
      muted: ["published"],
      cleared: [],
    })
  })

  it("clears an item for good, moving an older one up", async () => {
    const titles = Array.from({ length: 10 }, (_, i) => `Doc ${i}`)
    await renderBell(fakePayload([source("docs", titles)]).payload)
    openMenu()
    fireEvent.click(await screen.findByRole("button", { name: "Clear: Doc 0" }))

    expect(setPreference).toHaveBeenCalledExactlyOnceWith("notifications", {
      read: [],
      muted: [],
      cleared: ["docs:docs-0"],
    })
    expect(screen.queryByRole("link", { name: /^Doc 0/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Doc 8/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Clear: Doc 1" })).toHaveFocus()
  })

  it("leaves out what was cleared before, and reaches past it for older items", async () => {
    const titles = Array.from({ length: 30 }, (_, i) => `Doc ${i}`)
    const cleared = titles.slice(0, 20).map((_, i) => `docs:docs-${i}`)
    await renderBell(fakePayload([source("docs", titles)], { cleared }).payload)
    openMenu()
    expect(await screen.findAllByRole("listitem")).toHaveLength(8)
    expect(screen.getByRole("link", { name: /^Doc 20/ })).toBeInTheDocument()
  })

  it("says nothing is new once everything is cleared, keeping focus in the panel", async () => {
    await renderBell(fakePayload([source("docs", ["Alpha", "Beta"])]).payload)
    openMenu()
    fireEvent.click(await screen.findByRole("button", { name: "Clear: Beta" }))
    expect(screen.getByRole("button", { name: "Clear: Alpha" })).toHaveFocus()
    fireEvent.click(screen.getByRole("button", { name: "Clear: Alpha" }))
    expect(screen.getByText("Nothing new.")).toBeInTheDocument()
    expect(screen.getByRole("dialog")).toHaveFocus()
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument()
  })
})
