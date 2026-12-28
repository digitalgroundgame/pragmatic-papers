import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

const getSignedInUser = vi.hoisted(() => vi.fn())
vi.mock("@/plugins/sso", () => ({ getSignedInUser }))
vi.mock("@/plugins/signIn", () => ({ ssoOptions: {} }))
const configured = vi.hoisted(() => ({ value: true }))
vi.mock("@/integrations", () => ({
  listmonkServer: {},
  integrationStatus: () => ({ configured: configured.value }),
}))
vi.mock("@/integrations/listmonk", () => ({
  getNewsletterStatus: vi.fn(),
  subscribeMember: vi.fn(),
  subscribeVerifiedMember: vi.fn(),
  unsubscribeMember: vi.fn(),
}))

import {
  getNewsletterStatus,
  subscribeMember,
  subscribeVerifiedMember,
  unsubscribeMember,
} from "@/integrations/listmonk"
import { getSiteURL } from "@/utilities/getURL"
import { newsletterSubscriptionEndpoints } from "../subscription"

const member = {
  id: 1,
  name: "Ada",
  email: "ada@example.com",
  emailVerified: true,
  roles: ["member"],
}
const origin = new URL(getSiteURL()).origin

const call = async (method: "get" | "post" | "delete", from: string | null = origin) => {
  const endpoint = newsletterSubscriptionEndpoints.find((entry) => entry.method === method)!
  const response = await endpoint.handler({
    headers: new Headers(from ? { origin: from } : {}),
    payload: { logger: { error: vi.fn() } },
  } as unknown as PayloadRequest)
  return { status: response.status, body: await response.json() }
}

beforeEach(() => {
  vi.resetAllMocks()
  configured.value = true
  getSignedInUser.mockResolvedValue(member)
})

describe("/api/newsletter/subscription", () => {
  it("reads the signed-in reader's own subscription", async () => {
    vi.mocked(getNewsletterStatus).mockResolvedValue("pending")
    expect(await call("get", null)).toEqual({
      status: 200,
      body: { email: member.email, status: "pending" },
    })
    expect(getNewsletterStatus).toHaveBeenCalledWith(member.email)
  })

  it("subscribes a member at once, since their provider verified the address", async () => {
    vi.mocked(subscribeVerifiedMember).mockResolvedValue("subscribed")
    expect((await call("post")).body.status).toBe("subscribed")
    expect(subscribeMember).not.toHaveBeenCalled()
  })

  it.each([
    ["staff", { ...member, roles: ["writer"] }],
    ["an unverified address", { ...member, emailVerified: false }],
  ])("sends the confirmation email to %s", async (_, user) => {
    getSignedInUser.mockResolvedValue(user)
    vi.mocked(getNewsletterStatus).mockResolvedValue("none")
    expect((await call("post")).body.status).toBe("pending")
    expect(subscribeMember).toHaveBeenCalledWith({ email: member.email, name: "Ada" })
    expect(subscribeVerifiedMember).not.toHaveBeenCalled()
  })

  it("sends staff who already get it nothing", async () => {
    getSignedInUser.mockResolvedValue({ ...member, roles: ["admin"] })
    vi.mocked(getNewsletterStatus).mockResolvedValue("subscribed")
    expect((await call("post")).body.status).toBe("subscribed")
    expect(subscribeMember).not.toHaveBeenCalled()
  })

  it("unsubscribes", async () => {
    expect((await call("delete")).body.status).toBe("none")
    expect(unsubscribeMember).toHaveBeenCalledWith(member.email)
  })

  it.each([null, "https://evil.example"])("refuses a write from origin %s", async (from) => {
    expect((await call("post", from)).status).toBe(403)
    expect((await call("delete", from)).status).toBe(403)
    expect(unsubscribeMember).not.toHaveBeenCalled()
  })

  it("refuses someone signed out", async () => {
    getSignedInUser.mockResolvedValue(null)
    expect((await call("get")).status).toBe(401)
    expect((await call("delete")).status).toBe(401)
  })

  it("never sends a Destiny.gg placeholder address to the mailing list", async () => {
    getSignedInUser.mockResolvedValue({ ...member, email: "destiny-1@no-email.invalid" })
    expect((await call("get")).body).toEqual({ email: null, status: "none" })
    expect((await call("post")).status).toBe(400)
    expect(getNewsletterStatus).not.toHaveBeenCalled()
    expect(subscribeVerifiedMember).not.toHaveBeenCalled()
  })

  it("answers 502 without the mailing list's own words when it fails", async () => {
    vi.mocked(unsubscribeMember).mockRejectedValue(new Error("Listmonk PUT → 403: secret"))
    const { status, body } = await call("delete")
    expect(status).toBe(502)
    expect(JSON.stringify(body)).not.toContain("secret")
  })

  it("isn't there on a site with no mailing list", async () => {
    configured.value = false
    expect((await call("get")).status).toBe(404)
  })
})
