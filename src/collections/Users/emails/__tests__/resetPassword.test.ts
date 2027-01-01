import type { PayloadRequest } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Users } from "../../index"
import { resetPasswordHTML, resetPasswordSubject, resetPasswordURL } from "../resetPassword"

const req = {
  payload: {
    config: { routes: { admin: "/admin" }, admin: { routes: { reset: "/reset" } } },
    findGlobal: async () => ({ general: { siteName: "The Daily Pragmatist" } }),
  },
} as unknown as PayloadRequest

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("the password-reset email", () => {
  it("links to the admin's reset page on SERVER_URL, whatever host the request came in on", () => {
    vi.stubEnv("SERVER_URL", "https://pragmaticpapers.com/")
    expect(resetPasswordURL(req, "abc123")).toBe("https://pragmaticpapers.com/admin/reset/abc123")
  })

  it("puts the link in the button and the body", async () => {
    vi.stubEnv("SERVER_URL", "https://staging.pragmaticpapers.com")
    const html = await resetPasswordHTML({ req, token: "abc123" })
    const url = "https://staging.pragmaticpapers.com/admin/reset/abc123"
    expect(html.split(`href="${url}"`)).toHaveLength(3)
    expect(html).toContain("Choose a new password")
    expect(html).toContain("your account on The Daily Pragmatist")
    expect(await resetPasswordSubject({ req })).toBe("Reset your password for The Daily Pragmatist")
  })

  it("refuses to write one without a token", async () => {
    await expect(resetPasswordHTML({ req })).rejects.toThrow()
  })

  it("is the users collection's forgot-password email", () => {
    expect(Users.auth).toMatchObject({
      forgotPassword: {
        generateEmailHTML: resetPasswordHTML,
        generateEmailSubject: resetPasswordSubject,
      },
    })
  })
})
