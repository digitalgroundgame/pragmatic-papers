import { describe, expect, it } from "vitest"

import { renderAccountEmail } from "../AccountEmail"

const props = {
  preview: "Choose a new password.",
  heading: "Reset your password",
  intro: "Someone asked to reset the password for your account.",
  action: { label: "Choose a new password", url: "https://site.example.com/admin/reset/abc" },
  outro: "If that wasn't you, you can ignore this email.",
  siteUrl: "https://site.example.com",
}

async function renderEmail(): Promise<{ doc: Document; text: string }> {
  const { html, text } = await renderAccountEmail(props)
  document.documentElement.innerHTML = html.replace(/<!DOCTYPE[^>]*>|<\/?html[^>]*>/gi, "")
  return { doc: document, text }
}

describe("AccountEmail", () => {
  it("links the logo to the site, with an absolute image", async () => {
    const { doc } = await renderEmail()
    const logo = doc.querySelector('img[alt="The Pragmatic Papers"]')
    expect(logo).toHaveAttribute(
      "src",
      "https://site.example.com/the-pragmatic-papers-logo-dark.png",
    )
    expect(logo?.closest("a")).toHaveAttribute("href", "https://site.example.com")
  })

  it("puts the action in a button and spells the link out below it", async () => {
    const { doc } = await renderEmail()
    const links = [...doc.querySelectorAll('a[href="https://site.example.com/admin/reset/abc"]')]
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      "Choose a new password",
      "https://site.example.com/admin/reset/abc",
    ])
    expect(links[0]).toHaveStyle({ backgroundColor: "#e0330f", color: "rgb(255, 255, 255)" })
  })

  it("writes the passed words, and a plain-text twin with the link", async () => {
    const { doc, text } = await renderEmail()
    expect(doc.body).toHaveTextContent("Reset your password")
    expect(doc.body).toHaveTextContent("If that wasn't you, you can ignore this email.")
    expect(text).toContain("Someone asked to reset the password for your account.")
    expect(text).toContain("https://site.example.com/admin/reset/abc")
    expect(text).not.toContain("<")
  })
})
