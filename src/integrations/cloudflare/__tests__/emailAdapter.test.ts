import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { CloudflareEmailIntegration } from "../email"
import { canReceive, cloudflareEmailAdapter, toAddresses } from "../emailAdapter"

function setup(name: string | undefined = "Example Site") {
  const send = vi.fn(async () => "<id@example.com>")
  const connection = {
    sender: () => ({ address: "no-reply@example.com", name }),
    send,
  } as unknown as CloudflareEmailIntegration
  const logger = { info: vi.fn() }
  const adapter = cloudflareEmailAdapter(
    connection,
    async () => "The Daily Pragmatist",
  )({
    payload: { logger } as unknown as Payload,
  })
  return { adapter, send, logger }
}

describe("toAddresses", () => {
  it("reads nodemailer's address shapes", () => {
    expect(toAddresses("ada@example.com")).toEqual(["ada@example.com"])
    expect(toAddresses('"Pragmatic Papers" <no-reply@example.com>')).toEqual([
      { address: "no-reply@example.com", name: "Pragmatic Papers" },
    ])
    expect(toAddresses("Bob <bob@example.com>")).toEqual([
      { address: "bob@example.com", name: "Bob" },
    ])
    expect(toAddresses("<bare@example.com>")).toEqual(["bare@example.com"])
    expect(toAddresses({ address: "c@example.com", name: "C" })).toEqual([
      { address: "c@example.com", name: "C" },
    ])
    expect(toAddresses(undefined)).toEqual([])
  })

  it("splits lists only outside quotes", () => {
    expect(toAddresses('"Doe, Jane" <jane@example.com>, ada@example.com')).toEqual([
      { address: "jane@example.com", name: "Doe, Jane" },
      "ada@example.com",
    ])
    expect(toAddresses(["a@example.com", { address: "b@example.com" }])).toEqual([
      "a@example.com",
      "b@example.com",
    ])
  })
})

describe("canReceive", () => {
  it("is false only for reserved .invalid addresses", () => {
    expect(canReceive("destiny-1@no-email.invalid")).toBe(false)
    expect(canReceive({ address: "X@NO-EMAIL.INVALID" })).toBe(false)
    expect(canReceive("ada@example.com")).toBe(true)
  })
})

describe("cloudflareEmailAdapter", () => {
  it("takes Payload's sender defaults from the connection", () => {
    const { adapter } = setup()
    expect(adapter).toMatchObject({
      name: "cloudflare-email",
      defaultFromAddress: "no-reply@example.com",
      defaultFromName: "Example Site",
    })
  })

  it("sends what Payload's forgot-password operation hands it", async () => {
    const { adapter, send } = setup()
    const id = await adapter.sendEmail({
      from: '"Example Site" <no-reply@example.com>',
      to: "ada@example.com",
      subject: "Reset your password",
      html: "<p>Link</p>",
    })
    expect(id).toBe("<id@example.com>")
    expect(send).toHaveBeenCalledWith({
      to: ["ada@example.com"],
      cc: [],
      bcc: [],
      from: { address: "no-reply@example.com", name: "Example Site" },
      replyTo: undefined,
      subject: "Reset your password",
      html: "<p>Link</p>",
      text: undefined,
    })
  })

  it.each([
    ["Payload's nameless default", '"" <no-reply@example.com>', "The Daily Pragmatist"],
    ["no sender", undefined, "The Daily Pragmatist"],
    ["a sender with its own name", "Forms <no-reply@example.com>", "Forms"],
  ])("signs %s with the right name when the connection has none", async (_, from, name) => {
    const { adapter, send } = setup("")
    await adapter.sendEmail({ from, to: "ada@example.com", subject: "Hi", text: "Hi" })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ from: { address: "no-reply@example.com", name } }),
    )
  })

  it("leaves another address without a name as it is", async () => {
    const { adapter, send } = setup("")
    const from = "someone@example.org"
    await adapter.sendEmail({ from, to: "ada@example.com", subject: "Hi", text: "Hi" })
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ from }))
  })

  it("never sends to a placeholder address", async () => {
    const { adapter, send, logger } = setup()
    const id = await adapter.sendEmail({
      to: "destiny-1@no-email.invalid",
      subject: "Reset your password",
      text: "Link",
    })
    expect(id).toBeNull()
    expect(send).not.toHaveBeenCalled()
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("no recipient can receive it"))
  })

  it("drops placeholder addresses from a list and sends to the rest", async () => {
    const { adapter, send } = setup()
    await adapter.sendEmail({
      to: ["destiny-1@no-email.invalid", "ada@example.com"],
      bcc: "destiny-2@no-email.invalid",
      subject: "Hi",
      text: Buffer.from("Hi"),
    })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: ["ada@example.com"], bcc: [], text: "Hi" }),
    )
  })
})
