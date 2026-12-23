import type { BetterAuthOptions } from "better-auth"
import type { Payload } from "payload"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { adoptVerifiedEmail, configuredProviders, destinyEmail, emailTaken, getAuth } from "../auth"
import type { ResolvedSsoConfig } from "../types"
import { plainVerificationEmail } from "../verificationEmail"

const betterAuth = vi.fn((options: BetterAuthOptions) => ({ options }))
vi.mock("better-auth", () => ({ betterAuth }))

const google = { clientId: "google-id", clientSecret: "google-secret" }
const discord = { clientId: "discord-id", clientSecret: "discord-secret" }
const destiny = { clientId: "dgg-id", clientSecret: "dgg-secret" }
const digitalgroundgame = {
  clientId: "ak-id",
  clientSecret: "ak-secret",
  baseUrl: "https://auth.example.org",
}

const config = (overrides: Partial<ResolvedSsoConfig> = {}): ResolvedSsoConfig => ({
  enabled: async () => true,
  providers: () => ({ google, discord }),
  baseURL: () => "https://example.com",
  secret: () => "secret",
  usersSlug: "users",
  cookieName: "pp-session",
  payloadUserCookie: "payload-token-sso",
  signedInCookie: "pp-signed-in",
  isPayloadUser: () => true,
  accountPath: "/account",
  sessionSeconds: 3600,
  requiredUserColumns: [],
  hasPicture: async () => false,
  verificationEmail: plainVerificationEmail,
  ...overrides,
})

const pool = { query: vi.fn() }
const newPayload = () =>
  ({ db: { pool }, config: { routes: { api: "/api" } } }) as unknown as Payload

/** A user as Better Auth hands it to the create hooks. */
const newUser = (overrides: Record<string, unknown> = {}) =>
  ({ id: "9", name: "Ada", email: "ada@example.com", emailVerified: true, ...overrides }) as never

/** The options `getAuth` handed Better Auth for a fresh Payload instance. */
async function optionsFor(sso: ResolvedSsoConfig): Promise<BetterAuthOptions> {
  const auth = (await getAuth(newPayload(), sso)) as unknown as { options: BetterAuthOptions }
  return auth.options
}

beforeEach(() => {
  betterAuth.mockClear()
})

describe("getAuth", () => {
  it("creates one Better Auth per Payload instance", async () => {
    const payload = newPayload()
    const first = await getAuth(payload, config())
    const second = await getAuth(payload, config())
    await getAuth(newPayload(), config())

    expect(second).toBe(first)
    expect(betterAuth).toHaveBeenCalledTimes(2)
  })

  it("runs on Payload's own pool, under Payload's API route", async () => {
    const options = await optionsFor(config())
    expect(options.database).toBe(pool)
    expect(options.basePath).toBe("/api/auth")
    expect(options.baseURL).toBe("https://example.com")
    expect(options.secret).toBe("secret")
    expect(options.telemetry).toEqual({ enabled: false })
  })

  it("offers only the providers with credentials, none of them allowing sign-up", async () => {
    const options = await optionsFor(config({ providers: () => ({ google, discord: null }) }))
    expect(options.socialProviders).toEqual({ google: { ...google, disableSignUp: true } })
  })

  it("refuses to create a user however it's asked, without sign-up", async () => {
    const options = await optionsFor(config())
    expect(await options.databaseHooks?.user?.create?.before?.(newUser(), null)).toBe(false)
    expect(options.disabledPaths).toEqual(
      expect.arrayContaining(["/sign-up/email", "/update-user", "/delete-user"]),
    )
  })

  it("sends verification links through Payload's email adapter, never on its own", async () => {
    const sendEmail = vi.fn(async () => null)
    const payload = { ...newPayload(), sendEmail } as unknown as Payload
    const auth = (await getAuth(payload, config())) as unknown as { options: BetterAuthOptions }
    const { emailVerification } = auth.options

    expect(emailVerification).toMatchObject({ sendOnSignUp: false, sendOnSignIn: false })
    await emailVerification?.sendVerificationEmail?.({
      user: newUser(),
      url: "https://example.com/api/auth/verify-email?token=t",
      token: "t",
    })
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: "ada@example.com" }))
  })

  describe("with sign-up", () => {
    const enabled = vi.fn()
    const afterCreate = vi.fn()
    const signUp = { enabled, afterCreate, columns: () => ({ slug: "member-abc" }) }

    beforeEach(() => {
      enabled.mockReset().mockResolvedValue(true)
      afterCreate.mockReset()
    })

    it("lets a provider create a user only when the sign-in asks to", async () => {
      const options = await optionsFor(config({ providers: () => ({ google }), signUp }))
      expect(options.socialProviders).toEqual({
        google: { ...google, disableImplicitSignUp: true },
      })
    })

    it("writes the required columns in the same insert", async () => {
      const options = await optionsFor(config({ signUp }))
      expect(await options.databaseHooks?.user?.create?.before?.(newUser(), null)).toEqual({
        data: expect.objectContaining({ email: "ada@example.com", slug: "member-abc" }),
      })
    })

    it("refuses while sign-ups are closed", async () => {
      enabled.mockResolvedValue(false)
      const options = await optionsFor(config({ signUp }))
      expect(await options.databaseHooks?.user?.create?.before?.(newUser(), null)).toBe(false)
    })

    it("refuses an address the provider hasn't verified", async () => {
      const options = await optionsFor(config({ signUp }))
      const before = options.databaseHooks?.user?.create?.before
      expect(await before?.(newUser({ emailVerified: false }), null)).toBe(false)
      expect(enabled).not.toHaveBeenCalled()
    })

    it("takes Destiny.gg's placeholder, from Destiny.gg's callback only", async () => {
      const options = await optionsFor(config({ signUp }))
      const before = options.databaseHooks?.user?.create?.before
      const user = newUser({ email: "destiny-42@no-email.invalid", emailVerified: false })
      expect(await before?.(user, { params: { id: "destiny" } } as never)).toEqual({
        data: expect.objectContaining({ email: "destiny-42@no-email.invalid" }),
      })
      expect(await before?.(user, { params: { id: "discord" } } as never)).toBe(false)
    })

    it("hands the new user to Payload to finish", async () => {
      const options = await optionsFor(config({ signUp }))
      await options.databaseHooks?.user?.create?.after?.(newUser(), null)
      expect(afterCreate).toHaveBeenCalledWith({ payload: expect.anything(), userId: "9" })
    })
  })

  it("reads the users collection, and names its required columns without returning them", async () => {
    const options = await optionsFor(config({ usersSlug: "staff", requiredUserColumns: ["slug"] }))
    expect(options.user?.modelName).toBe("staff")
    expect(options.user?.additionalFields).toEqual({
      slug: { type: "string", required: false, input: false, returned: false },
    })
  })

  it("keeps sessions for the configured time, in the configured cookie", async () => {
    const options = await optionsFor(config({ sessionSeconds: 60, cookieName: "sso" }))
    expect(options.session?.expiresIn).toBe(60)
    expect(options.advanced?.cookies).toEqual({ session_token: { name: "sso" } })
    expect(options.advanced?.useSecureCookies).toBe(false)
  })

  it.each([
    ["https://example.com", true],
    ["http://localhost:8000", false],
  ])("marks the cookie Secure for %s: %s", async (baseURL, secure) => {
    const options = await optionsFor(config({ baseURL: () => baseURL }))
    expect(options.advanced?.defaultCookieAttributes).toEqual({ secure })
  })

  it("links a provider login to an existing user, and generates serial ids", async () => {
    const options = await optionsFor(config())
    expect(options.account?.accountLinking).toEqual({
      enabled: true,
      requireLocalEmailVerified: false,
      trustedProviders: ["destiny", "digitalgroundgame"],
      allowDifferentEmails: true,
    })
    expect(options.account?.encryptOAuthTokens).toBe(true)
    expect(options.advanced?.database).toEqual({ generateId: "serial" })
  })

  it("registers Destiny.gg through a plugin, not as a built-in provider", async () => {
    const options = await optionsFor(config({ providers: () => ({ google, destiny }) }))
    expect(Object.keys(options.socialProviders ?? {})).toEqual(["google"])
    expect(options.plugins?.map(({ id }) => id)).toEqual([
      "payload-linking",
      "payload-user-cookie",
      "destiny",
    ])
  })

  it("registers no Destiny.gg plugin without its credentials", async () => {
    const options = await optionsFor(config({ providers: () => ({ google, destiny: null }) }))
    expect(options.plugins?.map(({ id }) => id)).toEqual(["payload-linking", "payload-user-cookie"])
  })

  it("registers Digital Ground Game through Better Auth's generic OAuth", async () => {
    const options = await optionsFor(
      config({ providers: () => ({ google, digitalgroundgame }), signUp: undefined }),
    )
    expect(Object.keys(options.socialProviders ?? {})).toEqual(["google"])
    const plugin = options.plugins?.find(({ id }) => id === "generic-oauth") as
      { options: { config: Array<Record<string, unknown>> } } | undefined
    expect(plugin?.options.config).toEqual([
      expect.objectContaining({
        providerId: "digitalgroundgame",
        clientId: "ak-id",
        authorizationUrl: "https://auth.example.org/application/o/authorize/",
        disableSignUp: true,
      }),
    ])
  })

  it("registers no generic OAuth without Digital Ground Game's credentials", async () => {
    const options = await optionsFor(
      config({ providers: () => ({ google, digitalgroundgame: null }) }),
    )
    expect(options.plugins?.map(({ id }) => id)).not.toContain("generic-oauth")
  })
})

describe("emailTaken", () => {
  it("asks whether any user has the address, ignoring case", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ "?column?": 1 }] })
    expect(await emailTaken({ query } as never, "users", "Ada@Example.com")).toBe(true)
    expect(query.mock.calls[0]?.[1]).toEqual(["ada@example.com"])
  })

  it("is false when nobody has it", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] })
    expect(await emailTaken({ query } as never, "users", "new@example.com")).toBe(false)
  })
})

describe("destinyEmail", () => {
  const profile = { userId: 42, username: "Someone" }

  it("is the address of the user the account is linked to, by its Destiny.gg id", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ email: "linked@example.com" }] })
    expect(await destinyEmail({ query } as never, "users", profile)).toBe("linked@example.com")
    expect(query.mock.calls[0]?.[1]).toEqual(["42"])
  })

  it("is null for an account nobody has linked", async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] })
    expect(await destinyEmail({ query } as never, "users", profile)).toBeNull()
  })
})

describe("adoptVerifiedEmail", () => {
  beforeEach(() => pool.query.mockReset())

  it("replaces only a placeholder, with an address nobody else has", async () => {
    await adoptVerifiedEmail(pool as never, "users", "9", "Ada@Example.com")
    const [sql, values] = pool.query.mock.calls[0]!
    expect(sql).toContain("email like $3")
    expect(sql).toContain("not exists")
    expect(values).toEqual(["ada@example.com", 9, "%@no-email.invalid"])
  })

  it("never takes another placeholder", async () => {
    await adoptVerifiedEmail(pool as never, "users", "9", "destiny-1@no-email.invalid")
    expect(pool.query).not.toHaveBeenCalled()
  })
})

describe("validateUserInfo", () => {
  beforeEach(() => pool.query.mockReset())
  const validate = async (action: string, user: Record<string, unknown>) =>
    (await optionsFor(config())).user?.validateUserInfo?.(
      { user, source: { action, method: "oauth", oauth: { providerId: "discord" } } } as never,
      {} as never,
    )

  it("adopts the address a newly linked provider verified", async () => {
    await validate("link-account", { id: "9", email: "ada@example.com", emailVerified: true })
    expect(pool.query).toHaveBeenCalledOnce()
  })

  it("leaves sign-ins, and addresses nobody verified, alone", async () => {
    await validate("sign-in", { id: "9", email: "ada@example.com", emailVerified: true })
    await validate("link-account", { id: "9", email: "ada@example.com", emailVerified: false })
    expect(pool.query).not.toHaveBeenCalled()
  })
})

describe("connection pictures", () => {
  beforeEach(() => pool.query.mockReset())

  it("saves a newly linked account's picture to a user with none", async () => {
    const hasPicture = vi.fn(async () => false)
    const options = await optionsFor(config({ hasPicture }))
    await options.user?.validateUserInfo?.(
      {
        user: { id: "9", image: "https://cdn.discordapp.com/a.png" },
        source: { action: "link-account", method: "oauth", oauth: { providerId: "discord" } },
      } as never,
      {} as never,
    )
    await options.databaseHooks?.account?.create?.after?.(
      { id: "1", userId: "9", providerId: "discord" } as never,
      null,
    )
    expect(hasPicture).toHaveBeenCalledWith(expect.objectContaining({ userId: "9" }))
    const [sql, values] = pool.query.mock.calls.at(-1)!
    expect(sql).toContain("avatar_url is null")
    expect(values).toEqual(["https://cdn.discordapp.com/a.png", 9])
  })

  it("logs, rather than throws, when saving the picture fails", async () => {
    const warn = vi.fn()
    const payload = { ...newPayload(), logger: { warn } } as unknown as Payload
    const sso = config({
      hasPicture: async () => {
        throw new Error("connection lost")
      },
    })
    const { options } = (await getAuth(payload, sso)) as unknown as {
      options: BetterAuthOptions
    }
    await options.user?.validateUserInfo?.(
      {
        user: { id: "9", image: "https://cdn.discordapp.com/a.png" },
        source: { action: "link-account", method: "oauth", oauth: { providerId: "discord" } },
      } as never,
      {} as never,
    )
    await expect(
      options.databaseHooks?.account?.create?.after?.(
        { id: "1", userId: "9", providerId: "discord" } as never,
        null,
      ),
    ).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
  })

  it("keeps a sign-up's https picture, and drops any other", async () => {
    const options = await optionsFor(
      config({ signUp: { enabled: () => true, columns: () => ({ slug: "member-1" }) } }),
    )
    const before = options.databaseHooks?.user?.create?.before
    expect(
      await before?.(newUser({ image: "https://lh3.googleusercontent.com/a" }), null),
    ).toMatchObject({ data: { image: "https://lh3.googleusercontent.com/a" } })
    expect(await before?.(newUser({ image: "http://example.com/a.png" }), null)).toMatchObject({
      data: { image: null },
    })
  })
})

describe("configuredProviders", () => {
  it("lists the providers with credentials, in the config's order", () => {
    expect(configuredProviders(config({ providers: () => ({ discord, google }) }))).toEqual([
      "discord",
      "google",
    ])
    expect(configuredProviders(config({ providers: () => ({ google: null, discord }) }))).toEqual([
      "discord",
    ])
    expect(configuredProviders(config({ providers: () => ({}) }))).toEqual([])
  })
})
