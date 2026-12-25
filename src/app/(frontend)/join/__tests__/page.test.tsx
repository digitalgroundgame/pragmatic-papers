import { render, screen } from "@testing-library/react"
import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { switches, policies } = vi.hoisted(() => ({
  switches: { sso: true, comments: true },
  policies: [] as { title: string; slug: string }[],
}))
vi.mock("@/data/queries", () => ({ queryPolicyPages: async () => policies }))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: keyof typeof switches) => switches[name],
}))
vi.mock("@/data/globals", () => ({
  getGlobal: async () => ({
    copyright: { type: "custom", url: "https://example.com", label: "Digital Ground Game" },
  }),
}))
vi.mock("@/components/Join/JoinSignIn", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  JoinSignIn: () => <button>Sign in</button>,
}))

import JoinPage from "../page"

const renderPage = async () => render((await JoinPage()) as React.ReactElement)

describe("JoinPage", () => {
  beforeEach(() => {
    Object.assign(switches, { sso: true, comments: true })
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

  it("links the policies once they're published", async () => {
    const { unmount } = await renderPage()
    expect(screen.queryByRole("link", { name: "Privacy Policy" })).not.toBeInTheDocument()
    unmount()

    policies.push({ title: "Privacy Policy", slug: "privacy-policy" })
    await renderPage()
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy-policy",
    )
    policies.length = 0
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
