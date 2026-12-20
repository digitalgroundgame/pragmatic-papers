import type { Payload } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { getAuth } from "../auth"
import { startMemberSession } from "../memberSession"
import type { SsoPluginConfig } from "../types"

vi.mock("../auth", () => ({ getAuth: vi.fn() }))

const find = vi.fn()
const payload = { find } as unknown as Payload
const createSession = vi.fn()

const options: SsoPluginConfig = {
  enabled: true,
  providers: () => ({}),
  baseURL: () => "https://example.com",
  secret: () => "secret",
  isPayloadUser: (user) => ((user.roles as string[]) ?? []).includes("editor"),
  sessionSeconds: 60,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getAuth).mockResolvedValue({
    $context: Promise.resolve({ secret: "secret", internalAdapter: { createSession } }),
  } as never)
  createSession.mockResolvedValue({ token: "token" })
})

describe("startMemberSession()", () => {
  it("makes a session for the member and the cookies that carry it, signed", async () => {
    find.mockResolvedValue({ docs: [{ id: 8, roles: ["member"] }] })
    const result = await startMemberSession(payload, options, "Member@Example.com")

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: { equals: "member@example.com" } } }),
    )
    expect(createSession).toHaveBeenCalledWith("8")
    expect(result).toEqual({
      ok: true,
      cookies: [
        {
          name: "pp-session",
          value: expect.stringMatching(/^token\.[A-Za-z0-9+/=_-]+$/),
          httpOnly: true,
          maxAge: 60,
        },
        { name: "pp-signed-in", value: "1", httpOnly: false, maxAge: 60 },
      ],
    })
  })

  it("refuses staff, who sign in with a password", async () => {
    find.mockResolvedValue({ docs: [{ id: 7, roles: ["editor"] }] })
    expect(await startMemberSession(payload, options, "editor@example.com")).toMatchObject({
      ok: false,
      status: 409,
    })
    expect(createSession).not.toHaveBeenCalled()
  })

  it("answers 404 for an address nobody has", async () => {
    find.mockResolvedValue({ docs: [] })
    expect(await startMemberSession(payload, options, "nobody@example.com")).toEqual({
      ok: false,
      status: 404,
      error: "No user nobody@example.com",
    })
  })

  it("starts none while single sign-on is off", async () => {
    const result = await startMemberSession(payload, { ...options, enabled: false }, "m@e.com")
    expect(result).toMatchObject({ ok: false, status: 409 })
    expect(find).not.toHaveBeenCalled()
  })
})
