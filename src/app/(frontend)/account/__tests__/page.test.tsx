import { render, screen } from "@testing-library/react"
import type React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { switches } = vi.hoisted(() => ({ switches: { sso: true } }))
vi.mock("@/globals/Plugins/isPluginEnabled", () => ({
  isPluginEnabled: async (name: keyof typeof switches) => switches[name],
}))
vi.mock("@/components/Account", () => ({ Account: () => <p>The account</p> }))
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound")
  },
}))

import AccountPage from "../page"

describe("AccountPage", () => {
  beforeEach(() => {
    switches.sso = true
  })

  it("holds the account", async () => {
    render((await AccountPage()) as React.ReactElement)
    expect(screen.getByRole("article")).toHaveTextContent("The account")
  })

  it("is not found while single sign-on is off", async () => {
    switches.sso = false
    await expect(AccountPage()).rejects.toThrow("notFound")
  })
})
