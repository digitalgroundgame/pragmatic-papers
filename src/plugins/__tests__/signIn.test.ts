import type { Payload } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { commentsOn, likesOn, signUpProviders, ssoOptions } from "../signIn"

const payloadWith = (switches: Record<string, boolean>) =>
  ({
    findGlobal: vi.fn(async ({ slug }: { slug: string }) =>
      slug === "plugins" ? { switches } : {},
    ),
    update: vi.fn(),
  }) as unknown as Payload & { update: ReturnType<typeof vi.fn> }

afterEach(() => vi.unstubAllEnvs())

describe("ssoOptions", () => {
  it("follows the sso switch on System → Plugins, read fresh each time", async () => {
    const { enabled } = ssoOptions
    if (typeof enabled !== "function") throw new Error("enabled should read the switch")
    expect(await enabled(payloadWith({ sso: true }))).toBe(true)
    expect(await enabled(payloadWith({ sso: false }))).toBe(false)
  })

  it("says a user has a picture of their own only when they have a profile image", async () => {
    const withImage = (profileImage: number | null) =>
      ({ findByID: vi.fn(async () => ({ id: 3, profileImage })) }) as unknown as Payload
    expect(await ssoOptions.hasPicture?.({ payload: withImage(8), userId: "3" })).toBe(true)
    expect(await ssoOptions.hasPicture?.({ payload: withImage(null), userId: "3" })).toBe(false)
  })

  it("makes only staff Payload's user", () => {
    expect(ssoOptions.isPayloadUser?.({ roles: ["editor"] })).toBe(true)
    expect(ssoOptions.isPayloadUser?.({ roles: ["member"] })).toBe(false)
  })

  it("asks to confirm an address for the site by its name in Settings", async () => {
    const payload = {
      findGlobal: async () => ({ general: { siteName: "The Daily Pragmatist" } }),
    } as unknown as Payload
    const email = await ssoOptions.verificationEmail?.("https://example.com/v", { payload })

    expect(email?.subject).toBe("Confirm your email address for The Daily Pragmatist")
    expect(email?.text).toContain("your account on The Daily Pragmatist")
  })

  it("opens sign-ups with comments", async () => {
    const { signUp } = ssoOptions
    expect(await signUp?.enabled({ payload: payloadWith({ comments: true, sso: true }) })).toBe(
      true,
    )
    expect(await signUp?.enabled({ payload: payloadWith({ comments: false, sso: true }) })).toBe(
      false,
    )
  })

  it("gives each new member a random slug", () => {
    const first = ssoOptions.signUp?.columns?.()
    expect(first).toEqual({ slug: expect.stringMatching(/^member-[0-9a-f]{12}$/) })
    expect(ssoOptions.signUp?.columns?.()).not.toEqual(first)
  })

  it("makes a new user a member, keeping the random slug", async () => {
    const payload = payloadWith({})
    await ssoOptions.signUp?.afterCreate?.({ payload, userId: "12" })
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        id: 12,
        data: { roles: ["member"], generateSlug: false },
        overrideAccess: true,
      }),
    )
  })
})

describe("commentsOn", () => {
  it("needs single sign-on on too, since readers have no other way to sign in", async () => {
    expect(await commentsOn(payloadWith({ comments: true, sso: true }))).toBe(true)
    expect(await commentsOn(payloadWith({ comments: true, sso: false }))).toBe(false)
    expect(await commentsOn(payloadWith({ comments: false, sso: true }))).toBe(false)
  })
})

describe("likesOn", () => {
  it("needs comments and single sign-on on too, since readers sign up through them", async () => {
    const all = { likes: true, comments: true, sso: true }
    expect(await likesOn(payloadWith(all))).toBe(true)
    for (const off of ["likes", "comments", "sso"]) {
      expect(await likesOn(payloadWith({ ...all, [off]: false }))).toBe(false)
    }
  })
})

describe("signUpProviders", () => {
  it("lists the providers with credentials, Destiny.gg included", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "")
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "")
    vi.stubEnv("DISCORD_CLIENT_ID", "d")
    vi.stubEnv("DISCORD_CLIENT_SECRET", "d")
    vi.stubEnv("DESTINY_CLIENT_ID", "g")
    vi.stubEnv("DESTINY_CLIENT_SECRET", "g")

    expect(signUpProviders()).toEqual([
      { id: "destiny", label: "Destiny.gg" },
      { id: "discord", label: "Discord" },
    ])
  })

  it("puts Destiny.gg first", () => {
    for (const name of ["GOOGLE", "DISCORD", "DESTINY"]) {
      vi.stubEnv(`${name}_CLIENT_ID`, "x")
      vi.stubEnv(`${name}_CLIENT_SECRET`, "x")
    }

    expect(signUpProviders().map(({ id }) => id)).toEqual(["destiny", "google", "discord"])
    // The account page offers the same, in the same order.
    expect(ssoOptions.signInProviders?.()).toEqual(signUpProviders())
  })
})
