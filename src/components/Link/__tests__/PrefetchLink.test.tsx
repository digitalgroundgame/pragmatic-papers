import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type * as PrefetchLinkModule from "../PrefetchLink"

const status = vi.hoisted(() => ({ pending: false }))

vi.mock("next/link", () => ({
  useLinkStatus: () => status,
  default: ({ prefetch, ...props }: React.ComponentProps<"a"> & { prefetch?: boolean | null }) => (
    <a data-next-link data-prefetch={String(prefetch)} {...props} />
  ),
}))

async function load(clientNavigation: boolean): Promise<typeof PrefetchLinkModule> {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_CLIENT_NAVIGATION", clientNavigation ? "true" : "")
  return import("../PrefetchLink")
}

afterEach(() => {
  status.pending = false
  vi.unstubAllEnvs()
})

describe("isClientRoute", () => {
  it("accepts paths on this site", async () => {
    const { isClientRoute } = await load(true)
    expect(isClientRoute("/")).toBe(true)
    expect(isClientRoute("/articles/a-slug")).toBe(true)
    expect(isClientRoute("/administrators")).toBe(true)
  })

  it("rejects URLs, hashes and the routes the Worker sends to the origin", async () => {
    const { isClientRoute } = await load(true)
    expect(isClientRoute("https://example.com/")).toBe(false)
    expect(isClientRoute("//example.com/")).toBe(false)
    expect(isClientRoute("#footnote-1")).toBe(false)
    expect(isClientRoute("/admin")).toBe(false)
    expect(isClientRoute("/admin/collections/articles")).toBe(false)
    expect(isClientRoute("/api/media/file/a.png")).toBe(false)
  })
})

describe("PrefetchLink", () => {
  it("is a plain <a> without client navigation", async () => {
    const { PrefetchLink } = await load(false)
    render(<PrefetchLink href="/articles/a">A</PrefetchLink>)
    const link = screen.getByRole("link", { name: "A" })
    expect(link).toHaveAttribute("href", "/articles/a")
    expect(link).not.toHaveAttribute("data-next-link")
  })

  it("uses next/link for site paths, with its default in-view prefetch", async () => {
    const { PrefetchLink } = await load(true)
    const { fireEvent } = await import("@testing-library/react")
    const onMouseEnter = vi.fn()
    render(
      <PrefetchLink href="/articles/a" onMouseEnter={onMouseEnter}>
        A
      </PrefetchLink>,
    )
    const link = screen.getByRole("link", { name: "A" })
    expect(link).toHaveAttribute("data-next-link")
    expect(link).toHaveAttribute("data-prefetch", "undefined")
    fireEvent.mouseEnter(link)
    expect(onMouseEnter).toHaveBeenCalledOnce()
  })

  it("marks the link while the page it opens is loading, and only then", async () => {
    const { PrefetchLink } = await load(true)
    const page = () => <PrefetchLink href="/docs">Docs</PrefetchLink>
    const { rerender } = render(page())
    const link = screen.getByRole("link", { name: "Docs" })
    expect(link.querySelector("[data-link-pending]")).not.toBeInTheDocument()

    status.pending = true
    rerender(page())
    const marker = link.querySelector("[data-link-pending]")
    expect(marker).toBeInTheDocument()
    expect(marker).not.toBeVisible()
    expect(link).toHaveAccessibleName("Docs")
  })

  it("stays a plain <a> for external URLs, origin routes and new tabs", async () => {
    const { PrefetchLink } = await load(true)
    render(
      <>
        <PrefetchLink href="https://example.com/">External</PrefetchLink>
        <PrefetchLink href="/admin">Admin</PrefetchLink>
        <PrefetchLink href="/articles/a" target="_blank">
          New tab
        </PrefetchLink>
      </>,
    )
    for (const name of ["External", "Admin", "New tab"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute("data-next-link")
    }
  })
})
