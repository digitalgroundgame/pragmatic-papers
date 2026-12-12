import type { PayloadRequest } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Users } from "../../index"
import { resetPasswordHTML, resetPasswordSubject, resetPasswordURL } from "../resetPassword"

const req = {
  payload: { config: { routes: { admin: "/admin" }, admin: { routes: { reset: "/reset" } } } },
} as unknown as PayloadRequest

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("the password-reset email", () => {
  it("links to the admin's reset page on SERVER_URL, whatever host the request came in on", () => {
    vi.stubEnv("SERVER_URL", "https://pragmaticpapers.com/")
    expect(resetPasswordURL(req, "abc123")).toBe("https://pragmaticpapers.com/admin/reset/abc123")
  })

  it("puts the link in the body", () => {
    vi.stubEnv("SERVER_URL", "https://staging.pragmaticpapers.com")
    const html = resetPasswordHTML({ req, token: "abc123" })
    expect(html).toContain(
      '<a href="https://staging.pragmaticpapers.com/admin/reset/abc123">https://staging.pragmaticpapers.com/admin/reset/abc123</a>',
    )
    expect(resetPasswordSubject()).toBe("Reset your Pragmatic Papers password")
  })

  it("refuses to write one without a token", () => {
    expect(() => resetPasswordHTML({ req })).toThrow()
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
