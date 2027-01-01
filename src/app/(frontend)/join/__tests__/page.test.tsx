import { render, screen } from "@testing-library/react"
import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { MenuField, Page } from "@/payload-types"

const { switches, navItems } = vi.hoisted(() => ({
  switches: { sso: true, comments: true },
  navItems: [] as MenuField & object,
}))
vi.mock("@/data/siteName", () => ({ getSiteName: async () => "The Daily Pragmatist" }))
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/join",
}))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: keyof typeof switches) => switches[name],
}))
vi.mock("@/data/globals", () => ({
  getGlobal: async () => ({
    copyright: { type: "custom", url: "https://example.com", label: "Digital Ground Game" },
    navItems,
  }),
}))
vi.mock("@/components/Join/JoinSignIn", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  JoinSignIn: () => <button>Sign in</button>,
}))

import JoinPage, { generateMetadata } from "../page"

const renderPage = async () => render((await JoinPage()) as React.ReactElement)

/** A footer link to a page, as the global holds it with its document populated. */
const linkTo = (label: string, slug: string, _status: Page["_status"] = "published") => ({
  link: {
    type: "reference" as const,
    label,
    reference: { relationTo: "pages" as const, value: { slug, _status } as Page },
  },
})

describe("JoinPage", () => {
  beforeEach(() => {
    Object.assign(switches, { sso: true, comments: true })
    navItems.length = 0
  })

  it("offers both paths", async () => {
    await renderPage()
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { level: 2, name: /Defending democracy/ }),
    ).toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Digital Ground Game" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Join our Discord" })).toBeInTheDocument()
  })

  it("carries its own way home and copyright, having no site header or footer", async () => {
    await renderPage()
    expect(screen.getByRole("link", { name: "Link to Home" })).toHaveAttribute("href", "/")
    expect(screen.getByRole("link", { name: /Digital Ground Game/ })).toBeInTheDocument()
  })

  it("keeps the footer's links to published policies, and no others", async () => {
    navItems.push(
      linkTo("About", "about"),
      linkTo("Terms", "terms-of-use", "draft"),
      linkTo("Privacy", "privacy-policy"),
    )
    await renderPage()
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy-policy")
    expect(screen.queryByRole("link", { name: "Terms" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "About" })).not.toBeInTheDocument()
  })

  it("has no policy menu when the footer links none", async () => {
    navItems.push(linkTo("About", "about"))
    await renderPage()
    expect(screen.queryByRole("navigation", { name: "Policies" })).not.toBeInTheDocument()
  })

  it.each(["sso", "comments"] as const)(
    "keeps the staff sign-in and the Discord while %s is off",
    async (name) => {
      switches[name] = false
      await renderPage()
      expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument()
      expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument()
      expect(screen.getByRole("link", { name: "Continue with email" })).toHaveAttribute(
        "href",
        "/admin/login",
      )
      expect(screen.getByRole("link", { name: "Join our Discord" })).toBeInTheDocument()
    },
  )
})

it("says whom the community is behind by the site's name", async () => {
  await renderPage()
  expect(screen.getByText(/volunteer community behind The Daily Pragmatist/)).toBeInTheDocument()
})

describe("generateMetadata", () => {
  it("names the site as Settings does", async () => {
    expect(await generateMetadata()).toMatchObject({
      title: "Join us | The Daily Pragmatist",
      description: expect.stringContaining("Sign in to The Daily Pragmatist"),
    })
  })
})
