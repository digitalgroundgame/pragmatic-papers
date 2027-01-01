import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import { plainVerificationEmail, sendVerificationEmail } from "../verificationEmail"

describe("plainVerificationEmail", () => {
  it("carries the link in both bodies, escaped in the html", async () => {
    const url = "https://example.com/api/auth/verify-email?token=t&callbackURL=/account"
    const email = await plainVerificationEmail(url)
    expect(email.text).toContain(url)
    expect(email.html).toContain(
      'href="https://example.com/api/auth/verify-email?token=t&amp;callbackURL=/account"',
    )
  })
})

describe("sendVerificationEmail", () => {
  const newPayload = () => ({ sendEmail: vi.fn(async () => null) })

  it("goes out through Payload's email adapter", async () => {
    const payload = newPayload()
    await sendVerificationEmail(payload as unknown as Payload, {
      email: "ada@example.com",
      url: "https://example.com/v",
    })
    expect(payload.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "ada@example.com", subject: "Confirm your email address" }),
    )
  })

  it("uses the site's own email when it passes one", async () => {
    const payload = newPayload()
    const write = vi.fn(async (url: string) => ({ subject: "Ours", html: url, text: url }))
    await sendVerificationEmail(
      payload as unknown as Payload,
      { email: "ada@example.com", url: "https://example.com/v" },
      write,
    )
    expect(write).toHaveBeenCalledWith("https://example.com/v", { payload })
    expect(payload.sendEmail).toHaveBeenCalledWith({
      to: "ada@example.com",
      subject: "Ours",
      html: "https://example.com/v",
      text: "https://example.com/v",
    })
  })

  it("never sends to a placeholder address", async () => {
    const payload = newPayload()
    await sendVerificationEmail(payload as unknown as Payload, {
      email: "destiny-1@no-email.invalid",
      url: "https://example.com/v",
    })
    expect(payload.sendEmail).not.toHaveBeenCalled()
  })
})
