import config from "@payload-config"
import { NextRequest } from "next/server"
import { handleEndpoints, type Payload } from "payload"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import * as memberSessionRoute from "@/app/(frontend)/next/member-session/route"
import type { User } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"
import { createUser, getPayload } from "./helpers/testUsers"

// A signed-in member reads and changes their own newsletter subscription, against a stubbed
// Listmonk that remembers it.

vi.mock("next/headers", () => ({
  cookies: () => Promise.reject(new Error("no request scope")),
}))

const site = getSiteURL()
const LISTMONK = "https://listmonk.example.com"
let payload: Payload
let member: User
let cookie: string
let subscription: string | null

const api = (method: string, headers: Record<string, string> = { Cookie: cookie }) =>
  handleEndpoints({
    config,
    request: new Request(`${site}/api/newsletter/subscription`, {
      method,
      headers: { Origin: site, ...headers },
    }),
  })

beforeAll(async () => {
  payload = await getPayload()
  await payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso: true } },
    context: { disableRevalidate: true },
  })
  const admin = await createUser("admin")
  member = await createUser("member")
  await payload.db.updateOne({
    collection: "users",
    id: member.id,
    data: { emailVerified: true },
  })
  const { token } = await payload.login({
    collection: "users",
    data: { email: admin.email, password: "test-password" },
  })
  const session = await memberSessionRoute.POST(
    new NextRequest(`${site}/next/member-session`, {
      method: "POST",
      headers: { Authorization: `JWT ${token}` },
      body: JSON.stringify({ email: member.email }),
    }),
  )
  cookie = session.headers
    .getSetCookie()
    .map((pair) => pair.split(";")[0])
    .join("; ")
})

beforeEach(() => {
  subscription = null
  vi.stubEnv("LISTMONK_BASE_URL", LISTMONK)
  vi.stubEnv("LISTMONK_API_USER", "api")
  vi.stubEnv("LISTMONK_API_TOKEN", "token")
  vi.stubEnv("LISTMONK_NEWSLETTER_LIST_ID", "42")
  vi.stubEnv("LISTMONK_NEWSLETTER_LIST_UUID", "uuid")
  vi.stubEnv("NEWSLETTER_FROM_EMAIL", "newsletter@example.com")
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const { origin, pathname } = new URL(String(input))
    if (origin !== LISTMONK) throw new Error(`unexpected request to ${String(input)}`)
    const body = init?.body ? JSON.parse(String(init.body)) : null
    if (pathname === "/api/subscribers" && init?.method === "POST") {
      expect(body.email).toBe(member.email)
      subscription = "confirmed"
      return Response.json({ data: {} })
    }
    if (pathname === "/api/subscribers/lists") {
      subscription = body.action === "unsubscribe" ? "unsubscribed" : body.status
      return Response.json({ data: true })
    }
    const lists = [{ id: 42, subscription_status: subscription }]
    const results = subscription ? [{ id: 7, email: member.email, status: "enabled", lists }] : []
    return Response.json({ data: { results, total: results.length } })
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe("/api/newsletter/subscription", () => {
  it("lets a member subscribe with one click, unsubscribe, and subscribe again", async () => {
    const stands = async (method: string) => {
      const response = await api(method)
      expect(response.status).toBe(200)
      return response.json()
    }
    const { email } = member
    expect(await stands("GET")).toEqual({ email, status: "none" })
    expect(await stands("POST")).toEqual({ email, status: "subscribed" })
    expect(await stands("GET")).toEqual({ email, status: "subscribed" })
    expect(await stands("DELETE")).toEqual({ email, status: "none" })
    expect(await stands("GET")).toEqual({ email, status: "none" })
    expect(await stands("POST")).toEqual({ email, status: "subscribed" })
  })

  it("refuses someone signed out, and a write from another site", async () => {
    expect((await api("GET", {})).status).toBe(401)
    expect((await api("DELETE", { Cookie: cookie, Origin: "https://evil.example" })).status).toBe(
      403,
    )
  })
})
