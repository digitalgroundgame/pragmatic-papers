import type { PayloadRequest } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { accountEndpoints, MAX_NAME_LENGTH, normalizeName } from "../endpoints/account"
import { signedInUser } from "../session"
import type { ResolvedSsoConfig } from "../types"

vi.mock("../session", () => ({ signedInUser: vi.fn() }))

describe("normalizeName", () => {
  it("collapses spaces and drops control characters", () => {
    expect(normalizeName("  Ada \t  Lovelace\u0007 ")).toEqual({ ok: true, name: "Ada Lovelace" })
  })

  it.each([[undefined], [42], [""], ["   "]])("refuses %j", (raw) => {
    expect(normalizeName(raw)).toEqual({ ok: false, message: "Enter a name." })
  })

  it("refuses a name that's too long", () => {
    expect(normalizeName("a".repeat(MAX_NAME_LENGTH + 1))).toMatchObject({ ok: false })
    expect(normalizeName("a".repeat(MAX_NAME_LENGTH))).toMatchObject({ ok: true })
  })
})

describe("accountEndpoints", () => {
  const site = "https://example.com"
  const createdAt = "2026-10-18T12:00:00.000Z"
  const member = { id: 7, name: "Ada", email: "ada@example.com", roles: ["member"], createdAt }
  const signedIn = vi.fn()
  const enabled = vi.fn()
  const payload = { update: vi.fn(), delete: vi.fn() }

  const config = {
    enabled,
    providers: () => ({ google: { clientId: "g", clientSecret: "g" }, discord: null }),
    baseURL: () => site,
    usersSlug: "users",
    cookieName: "pp-session",
    payloadUserCookie: "payload-token-sso",
    signedInCookie: "pp-signed-in",
    roleLabel: (user: { roles?: string[] }) => (user.roles?.includes("editor") ? "Editor" : null),
    accountFields: {
      theme: (user: { gold?: boolean }) => ["ruled", "graph", ...(user.gold ? ["gold"] : [])],
    },
    isPayloadUser: (user: { roles?: string[] }) => !user.roles?.includes("member"),
  } as unknown as ResolvedSsoConfig

  const [get, patch, remove] = accountEndpoints(config)

  const call = (
    endpoint: typeof get,
    { body, origin = site }: { body?: unknown; origin?: string | null } = {},
  ) =>
    endpoint!.handler({
      payload,
      headers: new Headers(origin ? { origin } : {}),
      json: async () => body,
    } as unknown as PayloadRequest)

  beforeEach(() => {
    vi.clearAllMocks()
    enabled.mockResolvedValue(true)
    signedIn.mockResolvedValue(member)
    vi.mocked(signedInUser).mockImplementation(signedIn)
  })

  it("serves GET, PATCH and DELETE on /account", () => {
    expect(accountEndpoints(config).map(({ method, path }) => `${method} ${path}`)).toEqual([
      "get /account",
      "patch /account",
      "delete /account",
    ])
  })

  it("answers 404 while single sign-on is off, and 401 to nobody", async () => {
    enabled.mockResolvedValue(false)
    expect((await call(get)).status).toBe(404)
    enabled.mockResolvedValue(true)
    signedIn.mockResolvedValue(null)
    expect((await call(get)).status).toBe(401)
    expect((await call(patch, { body: { name: "X" } })).status).toBe(401)
    expect((await call(remove)).status).toBe(401)
  })

  it("tells someone signed out how to sign in", async () => {
    signedIn.mockResolvedValue(null)
    expect(await (await call(get)).json()).toMatchObject({
      providers: [{ id: "google", label: "Google" }],
    })

    const [inOrder] = accountEndpoints({
      ...config,
      signInProviders: () => [{ id: "destiny", label: "Destiny.gg" }],
    })
    expect(await (await call(inOrder!)).json()).toMatchObject({
      providers: [{ id: "destiny", label: "Destiny.gg" }],
    })
  })

  it("describes the account, hiding a placeholder address", async () => {
    expect(await (await call(get)).json()).toEqual({
      name: "Ada",
      email: "ada@example.com",
      image: null,
      joinedAt: createdAt,
      role: null,
      settings: { theme: null },
      choices: { theme: ["ruled", "graph"] },
      managedInAdmin: false,
    })
    signedIn.mockResolvedValue({ ...member, email: "destiny-1@no-email.invalid", name: 3 })
    expect(await (await call(get)).json()).toMatchObject({ name: "", email: null })
  })

  it("tells staff's picture, role and settings", async () => {
    signedIn.mockResolvedValue({
      ...member,
      roles: ["editor"],
      avatarUrl: "https://example.com/ada.webp",
      theme: "graph",
    })
    expect(await (await call(get)).json()).toMatchObject({
      image: "https://example.com/ada.webp",
      role: "Editor",
      settings: { theme: "graph" },
      managedInAdmin: true,
    })
  })

  it("saves a setting without touching the name, and refuses a value it doesn't know", async () => {
    payload.update.mockResolvedValue({ ...member, theme: "ruled" })
    const saved = await call(patch, { body: { theme: "ruled", roles: ["admin"] } })
    expect(await saved.json()).toMatchObject({ name: "Ada", settings: { theme: "ruled" } })
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { theme: "ruled" }, context: { disableRevalidate: true } }),
    )

    expect((await call(patch, { body: { theme: "gold" } })).status).toBe(400)
    expect((await call(patch, { body: { roles: ["admin"] } })).status).toBe(400)
    expect(payload.update).toHaveBeenCalledTimes(1)
  })

  it("offers a choice only to those who have it, and drops it when they no longer do", async () => {
    signedIn.mockResolvedValue({ ...member, gold: true, theme: "gold" })
    payload.update.mockResolvedValue({ ...member, gold: true, theme: "gold" })
    expect(await (await call(get)).json()).toMatchObject({
      settings: { theme: "gold" },
      choices: { theme: ["ruled", "graph", "gold"] },
    })
    expect((await call(patch, { body: { theme: "gold" } })).status).toBe(200)

    signedIn.mockResolvedValue({ ...member, theme: "gold" })
    expect(await (await call(get)).json()).toMatchObject({ settings: { theme: null } })
  })

  it("renames from the site only, refusing a bad name", async () => {
    payload.update.mockResolvedValue({ ...member, name: "Ada L." })

    const renamed = await call(patch, { body: { name: " Ada  L. " } })
    expect(renamed.status).toBe(200)
    expect(((await renamed.json()) as { name: string }).name).toBe("Ada L.")
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", id: 7, data: { name: "Ada L." } }),
    )

    expect((await call(patch, { body: { name: "" } })).status).toBe(400)
    expect((await call(patch, { body: { name: "X" }, origin: "https://evil.test" })).status).toBe(
      403,
    )
    expect((await call(patch, { body: { name: "X" }, origin: null })).status).toBe(403)
    expect(payload.update).toHaveBeenCalledTimes(1)
  })

  it("deletes a member's account and clears its cookies", async () => {
    const response = await call(remove)

    expect(response.status).toBe(200)
    expect(payload.delete).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "users", id: 7 }),
    )
    const cookies = response.headers.getSetCookie()
    expect(cookies).toEqual([
      expect.stringMatching(/^pp-session=; Path=\/; Max-Age=0; HttpOnly; SameSite=Lax; Secure$/),
      expect.stringMatching(/^payload-token-sso=;/),
      // The signed-in mark is the page's to read, so it isn't HttpOnly.
      expect.stringMatching(/^pp-signed-in=; Path=\/; Max-Age=0; SameSite=Lax; Secure$/),
    ])
  })

  it("leaves staff accounts, and cross-site requests, alone", async () => {
    signedIn.mockResolvedValue({ ...member, roles: ["editor"] })
    expect((await call(remove)).status).toBe(403)
    signedIn.mockResolvedValue(member)
    expect((await call(remove, { origin: "https://evil.test" })).status).toBe(403)
    expect(payload.delete).not.toHaveBeenCalled()
  })
})
