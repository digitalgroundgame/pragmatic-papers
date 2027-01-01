import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { acceptEndpoint } from "../endpoints/accept"
import type { InviteDoc, ResolvedInvitesConfig } from "../types"

const site = "https://example.com"
const TOKEN = "t".repeat(43)
const PASSWORD = "a long enough password"

const enabled = vi.fn()
const currentUser = vi.fn()
const lockQuery = vi.fn(async () => ({ rows: [] }))

const config = {
  usersSlug: "users",
  rolesField: "roles",
  roles: [{ value: "writer", label: "Writer", description: "Writes." }],
  canInvite: (user: { roles?: string[] } | null) => Boolean(user?.roles?.includes("editor")),
  isManager: () => false,
  currentUser,
  baseURL: () => site,
  expiryDays: 7,
  adminGroup: "System",
  siteName: async () => "The Site",
  disabled: false,
  enabled,
} as unknown as ResolvedInvitesConfig

const endpoint = acceptEndpoint(config)

/** What the fake database holds for one test. */
let db: {
  invite: InviteDoc | null
  maker: Record<string, unknown> | null
  existingUsers: number
  loginToken: string | undefined
}

const payload = {
  config: { routes: { admin: "/admin", api: "/api" }, cookiePrefix: "payload" },
  collections: {
    users: { config: { auth: { tokenExpiration: 7200, cookies: { sameSite: "Lax" } } } },
  },
  logger: { error: vi.fn() },
  db: {
    beginTransaction: vi.fn(async (): Promise<string | null> => "tx-1"),
    commitTransaction: vi.fn(async () => undefined),
    rollbackTransaction: vi.fn(async () => undefined),
    sessions: { "tx-1": { db: { execute: lockQuery } } },
  },
  find: vi.fn(async () => ({ docs: db.invite ? [db.invite] : [] })),
  count: vi.fn(async () => ({ totalDocs: db.existingUsers })),
  findByID: vi.fn(async () => db.maker),
  create: vi.fn(async ({ data }: { data: object }) => ({ id: 42, ...data })),
  update: vi.fn(async ({ data }: { data: object }) => ({ id: 1, ...data })),
  login: vi.fn(async () => ({ token: db.loginToken })),
}

function post(
  fields: Record<string, string> | null,
  { origin = site }: { origin?: string | null } = {},
) {
  const headers = new Headers(origin ? { origin } : {})
  const body = fields ? new URLSearchParams(fields) : null
  return endpoint.handler({
    payload,
    headers,
    formData: async () => {
      if (!body) throw new Error("not a form")
      const form = new FormData()
      body.forEach((value, key) => form.append(key, value))
      return form
    },
  } as unknown as PayloadRequest)
}

const create = (extra: Record<string, string> = {}) =>
  post({
    token: TOKEN,
    intent: "create",
    name: "New Writer",
    email: "New@Example.com",
    password: PASSWORD,
    ...extra,
  })

const location = (response: Response) => response.headers.get("location")
const errorOf = (response: Response) =>
  new URL(location(response) ?? "", site).searchParams.get("error")

beforeEach(() => {
  vi.clearAllMocks()
  enabled.mockResolvedValue(true)
  currentUser.mockResolvedValue(null)
  db = {
    invite: {
      id: 1,
      role: "writer",
      token: TOKEN,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      createdBy: 5,
    },
    maker: { id: 5, roles: ["editor"] },
    existingUsers: 0,
    loginToken: "jwt",
  }
})

describe("POST /api/invites/accept", () => {
  it("answers 404 while switched off and 403 to another origin", async () => {
    enabled.mockResolvedValue(false)
    expect((await create()).status).toBe(404)
    enabled.mockResolvedValue(true)
    expect((await post({ token: TOKEN }, { origin: "https://evil.example" })).status).toBe(403)
    expect((await post({ token: TOKEN }, { origin: null })).status).toBe(403)
    expect(payload.find).not.toHaveBeenCalled()
  })

  it("sends a post with no form or a malformed code to the admin", async () => {
    expect(location(await post(null))).toBe("/admin")
    expect(location(await post({ token: "../x" }))).toBe("/admin")
    expect(payload.find).not.toHaveBeenCalled()
  })

  it("sends an unknown code back to a generic invite page", async () => {
    db.invite = null
    const response = await create()
    expect(response.status).toBe(303)
    expect(location(response)).toBe(`/admin/join/invite/${TOKEN}?error=invalid`)
  })

  it.each([
    ["accepted", { acceptedAt: "2026-12-01T00:00:00Z" }],
    ["revoked", { revoked: true }],
    ["expired", { expiresAt: "2000-01-01T00:00:00Z" }],
  ] as const)("refuses an invite that's %s", async (state, data) => {
    db.invite = { ...db.invite!, ...data }
    const response = await create()
    expect(location(response)).toBe(`/admin/join/writer/${TOKEN}?error=${state}`)
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("creates the account under a lock, spends the invite and signs them in", async () => {
    const response = await create()
    expect(response.status).toBe(303)
    expect(location(response)).toBe("/admin")
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(response.headers.get("set-cookie")).toMatch(/^payload-token=jwt;/)
    expect(lockQuery).toHaveBeenCalledOnce()
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        data: {
          name: "New Writer",
          email: "new@example.com",
          password: PASSWORD,
          roles: ["writer"],
        },
        overrideAccess: true,
      }),
    )
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "invites",
        id: 1,
        data: expect.objectContaining({ acceptedBy: 42 }),
      }),
    )
    expect(payload.login).toHaveBeenCalledWith(
      expect.objectContaining({ data: { email: "new@example.com", password: PASSWORD } }),
    )
    expect(payload.db.commitTransaction).toHaveBeenCalled()
    expect(payload.db.rollbackTransaction).not.toHaveBeenCalled()
  })

  it.each([
    ["missing-fields", { name: "" }],
    ["missing-fields", { password: "" }],
    ["weak-password", { password: "short" }],
  ] as const)("says %s before touching the database", async (error, extra) => {
    expect(errorOf(await create(extra))).toBe(error)
    expect(lockQuery).not.toHaveBeenCalled()
  })

  it("holds an invite locked to an email to that address, in any case", async () => {
    db.invite = { ...db.invite!, email: "only@example.com" }
    expect(errorOf(await create())).toBe("email-mismatch")
    expect(errorOf(await create({ email: "ONLY@example.com" }))).toBeNull()
  })

  it("rolls back when the address is taken or the invite was used while it waited", async () => {
    db.existingUsers = 1
    expect(errorOf(await create())).toBe("email-taken")
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.db.rollbackTransaction).toHaveBeenCalledTimes(1)

    db.existingUsers = 0
    payload.find
      .mockResolvedValueOnce({ docs: [db.invite!] })
      .mockResolvedValueOnce({ docs: [{ ...db.invite!, acceptedAt: "2026-12-15T00:00:00Z" }] })
    expect(errorOf(await create())).toBe("accepted")
    expect(payload.create).not.toHaveBeenCalled()

    payload.find.mockResolvedValueOnce({ docs: [db.invite!] }).mockResolvedValueOnce({ docs: [] })
    expect(errorOf(await create())).toBe("invalid")
  })

  it.each([
    ["is gone", { maker: null }],
    ["can no longer invite to the role", { maker: { id: 5, roles: ["writer"] } }],
  ])("treats an invite as withdrawn once its maker %s", async (_, change) => {
    Object.assign(db, change)
    expect(errorOf(await create())).toBe("revoked")
    expect(payload.create).not.toHaveBeenCalled()
    expect(payload.db.rollbackTransaction).toHaveBeenCalled()
  })

  it("treats an invite with no maker as withdrawn, without looking one up", async () => {
    db.invite = { ...db.invite!, createdBy: null }
    expect(errorOf(await create())).toBe("revoked")
    expect(payload.findByID).not.toHaveBeenCalled()
    db.invite = { ...db.invite!, createdBy: { id: 5 } }
    expect(errorOf(await create())).toBeNull()
  })

  it("rolls back and says so when signing in fails or something throws", async () => {
    db.loginToken = undefined
    expect(errorOf(await create())).toBe("failed")
    expect(payload.db.rollbackTransaction).toHaveBeenCalled()

    db.loginToken = "jwt"
    payload.create.mockRejectedValueOnce(new Error("db down"))
    expect(errorOf(await create())).toBe("failed")
    expect(payload.logger.error).toHaveBeenCalled()
  })

  it("refuses to run without a transaction to hold the lock", async () => {
    payload.db.beginTransaction.mockResolvedValueOnce(null)
    expect(errorOf(await create())).toBe("failed")
    expect(payload.create).not.toHaveBeenCalled()
  })

  describe("into a signed-in account", () => {
    const accept = () => post({ token: TOKEN, intent: "accept" })

    it("adds the role, drops member and spends the invite", async () => {
      currentUser.mockResolvedValue({ id: 9, email: "pat@example.com", roles: ["member"] })
      const response = await accept()
      expect(location(response)).toBe("/admin")
      expect(response.headers.get("set-cookie")).toBeNull()
      expect(payload.update).toHaveBeenCalledWith(
        expect.objectContaining({ collection: "users", id: 9, data: { roles: ["writer"] } }),
      )
      expect(payload.update).toHaveBeenCalledWith(
        expect.objectContaining({
          collection: "invites",
          data: expect.objectContaining({ acceptedBy: 9 }),
        }),
      )
    })

    it("asks for a sign-in, and holds a locked invite to its address", async () => {
      expect(errorOf(await accept())).toBe("not-signed-in")
      currentUser.mockResolvedValue({ id: 9, email: "pat@example.com", roles: [] })
      db.invite = { ...db.invite!, email: "someone@example.com" }
      expect(errorOf(await accept())).toBe("email-mismatch")
      expect(payload.update).not.toHaveBeenCalled()
    })

    it("refuses an invite used while it waited for the lock", async () => {
      currentUser.mockResolvedValue({ id: 9, email: "pat@example.com", roles: [] })
      payload.find
        .mockResolvedValueOnce({ docs: [db.invite!] })
        .mockResolvedValueOnce({ docs: [{ ...db.invite!, revoked: true }] })
      expect(errorOf(await accept())).toBe("revoked")
      expect(payload.update).not.toHaveBeenCalled()
    })
  })
})
