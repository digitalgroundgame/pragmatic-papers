import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("next/form", () => ({
  default: (props: React.ComponentProps<"form">) => <form data-next-form {...props} />,
}))

async function renderForm(clientNavigation: boolean): Promise<HTMLElement> {
  vi.resetModules()
  vi.stubEnv("NEXT_PUBLIC_CLIENT_NAVIGATION", clientNavigation ? "true" : "")
  const { NavigationForm } = await import("../NavigationForm")
  render(
    <NavigationForm action="/search" aria-label="Search">
      <input name="q" />
    </NavigationForm>,
  )
  return screen.getByRole("form", { name: "Search" })
}

afterEach(() => vi.unstubAllEnvs())

describe("NavigationForm", () => {
  it("navigates client-side where links do", async () => {
    const form = await renderForm(true)
    expect(form).toHaveAttribute("data-next-form")
    expect(form).toHaveAttribute("action", "/search")
  })

  it("is a plain GET form without client navigation", async () => {
    const form = await renderForm(false)
    expect(form).not.toHaveAttribute("data-next-form")
    expect(form).toHaveAttribute("action", "/search")
    expect(form).toHaveAttribute("method", "get")
  })
})
