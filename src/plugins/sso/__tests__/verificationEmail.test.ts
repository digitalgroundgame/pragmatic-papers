import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import { sendVerificationEmail, verificationEmail } from "../verificationEmail"

describe("verificationEmail", () => {
  it("carries the link in both bodies, escaped in the html", () => {
    const url = "https://example.com/api/auth/verify-email?token=t&callbackURL=/account"
    const email = verificationEmail(url)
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

  it("never sends to a placeholder address", async () => {
    const payload = newPayload()
    await sendVerificationEmail(payload as unknown as Payload, {
      email: "destiny-1@no-email.invalid",
      url: "https://example.com/v",
    })
    expect(payload.sendEmail).not.toHaveBeenCalled()
  })
})
