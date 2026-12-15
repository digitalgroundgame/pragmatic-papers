import { afterEach, describe, expect, it, vi } from "vitest"

import { integrationStatus } from "../../types"
import { cloudflareEmail } from "../index"

const email = cloudflareEmail({
  id: "cloudflare-email-example",
  label: "Example email",
  accountEnv: "EXAMPLE_ACCOUNT_ID",
  tokenEnv: "EXAMPLE_EMAIL_TOKEN",
  fromEnv: "EXAMPLE_FROM",
  fromNameEnv: "EXAMPLE_FROM_NAME",
  defaultFromName: "Example Site",
})

const reply = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

function configure() {
  vi.stubEnv("EXAMPLE_ACCOUNT_ID", "acct123")
  vi.stubEnv("EXAMPLE_EMAIL_TOKEN", "secret-token")
  vi.stubEnv("EXAMPLE_FROM", "no-reply@example.com")
  vi.stubEnv("EXAMPLE_FROM_NAME", "")
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("cloudflareEmail", () => {
  it("names the variables it's missing when unconfigured, never a value", () => {
    vi.stubEnv("EXAMPLE_ACCOUNT_ID", "")
    vi.stubEnv("EXAMPLE_EMAIL_TOKEN", "")
    vi.stubEnv("EXAMPLE_FROM", "")
    vi.stubEnv("EXAMPLE_FROM_NAME", "")
    expect(integrationStatus(email)).toMatchObject({
      service: "Cloudflare",
      target: "cloudflare:email (no sender configured)",
      configured: false,
      missing: ["EXAMPLE_ACCOUNT_ID", "EXAMPLE_EMAIL_TOKEN", "EXAMPLE_FROM"],
      unset: ["EXAMPLE_FROM_NAME"],
    })
  })

  it("is configured with all three, and describes itself by sender only", () => {
    configure()
    const status = integrationStatus(email)
    expect(status).toMatchObject({
      configured: true,
      target: "cloudflare:email/no-reply@example.com",
    })
    expect(JSON.stringify(status)).not.toContain("secret-token")
  })

  it("sends as the default name unless one is set", () => {
    configure()
    expect(email.sender()).toEqual({ address: "no-reply@example.com", name: "Example Site" })
    vi.stubEnv("EXAMPLE_FROM_NAME", "Someone Else")
    expect(email.sender()).toEqual({ address: "no-reply@example.com", name: "Someone Else" })
  })

  it("posts the message to the account's send endpoint with the token as a bearer", async () => {
    configure()
    const fetchImpl = vi.fn(async () =>
      reply(200, { success: true, errors: [], result: { message_id: "<id@example.com>" } }),
    )

    const id = await email.send(
      {
        to: ["ada@example.com", { address: "bob@example.com", name: "Bob" }],
        replyTo: "help@example.com",
        subject: "Hello",
        html: "<p>Hi</p>",
        text: "Hi",
      },
      { fetchImpl },
    )

    expect(id).toBe("<id@example.com>")
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/acct123/email/sending/send",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: "Bearer secret-token" }),
        signal: expect.any(AbortSignal),
      }),
    )
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({
      to: ["ada@example.com", { address: "bob@example.com", name: "Bob" }],
      from: { address: "no-reply@example.com", name: "Example Site" },
      reply_to: "help@example.com",
      subject: "Hello",
      html: "<p>Hi</p>",
      text: "Hi",
    })
  })

  it("throws Cloudflare's reasons on a refusal, without the token", async () => {
    configure()
    const fetchImpl = vi.fn(async () =>
      reply(403, {
        success: false,
        errors: [{ code: 10204, message: "email.sending.error.email.sender_not_configured" }],
      }),
    )
    const sent = email.send({ to: "ada@example.com", subject: "Hi", text: "Hi" }, { fetchImpl })
    await expect(sent).rejects.toThrow(
      "Cloudflare Email Sending failed (HTTP 403): 10204 email.sending.error.email.sender_not_configured",
    )
    await expect(sent).rejects.not.toThrow("secret-token")
  })

  it("throws on a non-JSON error page with the status", async () => {
    configure()
    const fetchImpl = vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 502 }))
    await expect(
      email.send({ to: "ada@example.com", subject: "Hi", text: "Hi" }, { fetchImpl }),
    ).rejects.toThrow("Cloudflare Email Sending failed (HTTP 502)")
  })

  it("refuses to send unconfigured or without a body, before any request", async () => {
    const fetchImpl = vi.fn()
    vi.stubEnv("EXAMPLE_EMAIL_TOKEN", "")
    await expect(
      email.send({ to: "ada@example.com", subject: "Hi", text: "Hi" }, { fetchImpl }),
    ).rejects.toThrow("needs EXAMPLE_ACCOUNT_ID, EXAMPLE_EMAIL_TOKEN, EXAMPLE_FROM")

    configure()
    await expect(
      email.send({ to: "ada@example.com", subject: "Hi" }, { fetchImpl }),
    ).rejects.toThrow("html or a text body")
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
