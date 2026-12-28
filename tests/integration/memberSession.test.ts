import config from "@payload-config"
import { NextRequest } from "next/server"
import { handleEndpoints, type Payload } from "payload"
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import * as memberSessionRoute from "@/app/(frontend)/next/member-session/route"
import type { User } from "@/payload-types"
import { SSO_COOKIE_NAME, type AccountSummary } from "@/plugins/sso"
import { getSiteURL } from "@/utilities/getURL"
import { createUser, getPayload, type Role } from "./helpers/testUsers"

vi.mock("next/headers", () => ({
  cookies: () => Promise.reject(new Error("no request scope")),
}))

let payload: Payload
let member: User
let editor: User
const tokens = new Map<Role, string>()
const site = getSiteURL()

const setSso = (sso: boolean) =>
  payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso } },
    context: { disableRevalidate: true },
  })

beforeAll(async () => {
  payload = await getPayload()
  member = await createUser("member")
  editor = await createUser("editor")
  for (const role of ["admin", "editor"] as const) {
    const user = role === "editor" ? editor : await createUser(role)
    const login = await payload.login({
      collection: "users",
      data: { email: user.email, password: "test-password" },
    })
    tokens.set(role, login.token!)
  }
})

beforeEach(async () => {
  await setSso(true)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

const start = (role: Role | undefined, body: unknown) =>
  memberSessionRoute.POST(
    new NextRequest(`${site}/next/member-session`, {
      method: "POST",
      headers: role ? { Authorization: `JWT ${tokens.get(role)}` } : {},
      body: JSON.stringify(body),
    }),
  )

const cookiesFrom = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ")

describe("POST /next/member-session", () => {
  it("signs the browser in as the member", async () => {
    const response = await start("admin", { email: member.email })
    expect(response.status).toBe(200)
    const cookie = cookiesFrom(response)
    expect(cookie).toContain(`${SSO_COOKIE_NAME}=`)

    const account = await handleEndpoints({
      config,
      request: new Request(`${site}/api/account`, { headers: { Origin: site, Cookie: cookie } }),
    })
    expect(account.status).toBe(200)
    expect((await account.json()) as AccountSummary).toMatchObject({
      email: member.email,
      managedInAdmin: false,
    })
  })

  it.each([undefined, "editor"] as const)("refuses %s", async (role) => {
    const response = await start(role, { email: member.email })
    expect(response.status).toBe(403)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it("refuses everyone in production, admins included", async () => {
    vi.stubEnv("NODE_ENV", "production")
    expect((await start("admin", { email: member.email })).status).toBe(403)
  })

  it("starts no session for staff, who have a password", async () => {
    const response = await start("admin", { email: editor.email })
    expect(response.status).toBe(409)
    expect(response.headers.getSetCookie()).toEqual([])
  })

  it("answers 404 for an address nobody has, and 400 without one", async () => {
    expect((await start("admin", { email: "nobody@example.com" })).status).toBe(404)
    expect((await start("admin", {})).status).toBe(400)
  })

  it("starts none while single sign-on is off", async () => {
    await setSso(false)
    const response = await start("admin", { email: member.email })
    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: "Single sign-on is off on System → Plugins" })
  })
})
