import { render, screen } from "@testing-library/react"
import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { switches } = vi.hoisted(() => ({ switches: { sso: true } }))
vi.mock("@/data/siteName", () => ({ getSiteName: async () => "The Daily Pragmatist" }))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: keyof typeof switches) => switches[name],
}))
vi.mock("@/components/Account", () => ({
  Account: ({ pieces }: { pieces: object }) => <p>The account, with {Object.keys(pieces)}</p>,
}))
vi.mock("@/components/Account/getCardPieces", () => ({
  getCardPieces: async () => ({ "gold-seal": {} }),
}))
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound")
  },
}))

import AccountPage, { generateMetadata } from "../page"

describe("AccountPage", () => {
  beforeEach(() => {
    switches.sso = true
  })

  it("holds the account, and gives it the published pieces", async () => {
    render((await AccountPage()) as React.ReactElement)
    expect(screen.getByRole("article")).toHaveTextContent("The account, with gold-seal")
  })

  it("is not found while single sign-on is off", async () => {
    switches.sso = false
    await expect(AccountPage()).rejects.toThrow("notFound")
  })
})

describe("generateMetadata", () => {
  it("names the site as Settings does, and keeps the page out of search", async () => {
    expect(await generateMetadata()).toEqual({
      title: "Your account | The Daily Pragmatist",
      robots: { index: false },
    })
  })
})
