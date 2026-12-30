import config from "@payload-config"
import { handleEndpoints, type Payload } from "payload"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

import { invitePageProps } from "@/plugins/invites/components/invitePageProps"
import type { Invite, User } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"
import { createUser, getPayload, type Role } from "./helpers/testUsers"

// Staff make invites as the local API with their user; the invite page's form posts to
// /api/invites/accept as a browser would, and the page's props are read as the admin view does.

vi.mock("next/headers", () => ({
  cookies: () => Promise.reject(new Error("no request scope")),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`)
  },
}))

let payload: Payload
const site = getSiteURL()
const PASSWORD = "a long enough password"

const cookiesFrom = (response: Response): string =>
  response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .filter((pair) => !pair?.endsWith("="))
    .join("; ")

const api = (path: string, init: RequestInit = {}) =>
  handleEndpoints({
    config,
    request: new Request(`${site}/api${path}`, {
      ...init,
      headers: { Origin: site, ...init.headers },
    }),
  })

/** Posts the invite page's form. */
const accept = (fields: Record<string, string>, headers: Record<string, string> = {}) =>
  api("/invites/accept", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(fields).toString(),
  })

const setSwitch = (invites: boolean) =>
  payload.updateGlobal({
    slug: "plugins",
    data: { switches: { sso: true, comments: true, invites } },
    context: { disableRevalidate: true },
  })

const users: Partial<Record<Role, User>> = {}

async function invite(as: User, data: Partial<Invite> & Pick<Invite, "role">): Promise<Invite> {
  return payload.create({
    collection: "invites",
    data: { invitee: "Someone new", ...data } as Invite,
    user: as,
    overrideAccess: false,
  })
}

const unique = () => `invitee-${crypto.randomUUID().slice(0, 8)}@example.com`

const userByEmail = async (email: string) =>
  (await payload.find({ collection: "users", where: { email: { equals: email } }, depth: 0 }))
    .docs[0]

const errorOf = (response: Response) =>
  new URL(response.headers.get("location") ?? "", site).searchParams.get("error")

const requestFor = (cookie?: string) => {
  const headers = new Headers(cookie ? { Cookie: cookie } : {})
  return { payload, headers, user: null } as never
}

beforeAll(async () => {
  payload = await getPayload()
  for (const role of ["admin", "chief-editor", "editor", "writer", "narrator", "member"] as const) {
    users[role] = await createUser(role)
  }
})

beforeEach(async () => {
  await setSwitch(true)
})

afterAll(async () => {
  await setSwitch(false)
})

describe("who can invite", () => {
  const cases: [Role, string[]][] = [
    ["admin", ["writer", "narrator", "editor", "chief-editor", "admin"]],
    ["chief-editor", ["writer", "narrator", "editor", "chief-editor"]],
    ["editor", ["writer", "narrator"]],
    ["writer", []],
    ["narrator", []],
    ["member", []],
  ]
  const all = ["writer", "narrator", "editor", "chief-editor", "admin"] as const

  it.each(cases)("%s invites to exactly %j", async (role, allowed) => {
    for (const target of all) {
      const attempt = invite(users[role]!, { role: target })
      if (allowed.includes(target)) await expect(attempt).resolves.toMatchObject({ role: target })
      else await expect(attempt).rejects.toThrow()
    }
  })

  it("stamps the code and maker, and ignores ones sent in", async () => {
    const made = await invite(users.editor!, {
      role: "writer",
      token: "chosen-by-the-client-000000",
      createdBy: users.admin!.id,
    })
    expect(made.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(made.token).not.toBe("chosen-by-the-client-000000")
    expect(typeof made.createdBy === "object" ? made.createdBy?.id : made.createdBy).toBe(
      users.editor!.id,
    )
    expect(made.link).toBe(`${site}/admin/join/writer/${made.token}`)
  })

  it("lets editors see and change only their own invites; admins see all", async () => {
    const editorsOwn = await invite(users.editor!, { role: "writer" })
    const otherEditor = await createUser("editor")
    const theirs = await invite(otherEditor, { role: "narrator" })

    const seen = await payload.find({
      collection: "invites",
      user: users.editor!,
      overrideAccess: false,
      limit: 0,
    })
    const ids = seen.docs.map((doc) => doc.id)
    expect(ids).toContain(editorsOwn.id)
    expect(ids).not.toContain(theirs.id)
    await expect(
      payload.update({
        collection: "invites",
        id: theirs.id,
        data: { revoked: true },
        user: users.editor!,
        overrideAccess: false,
      }),
    ).rejects.toThrow()

    const adminSees = await payload.find({
      collection: "invites",
      user: users.admin!,
      overrideAccess: false,
      limit: 0,
    })
    expect(adminSees.docs.map((doc) => doc.id)).toEqual(
      expect.arrayContaining([editorsOwn.id, theirs.id]),
    )
  })

  it("won't let an editor raise their invite's role above them", async () => {
    const made = await invite(users.editor!, { role: "writer" })
    await expect(
      payload.update({
        collection: "invites",
        id: made.id,
        data: { role: "admin" },
        user: users.editor!,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it("keeps admin-role invites out of a chief editor's reach", async () => {
    const adminInvite = await invite(users.admin!, { role: "admin" })
    const editorInvite = await invite(users.admin!, { role: "editor" })
    const seen = await payload.find({
      collection: "invites",
      user: users["chief-editor"]!,
      overrideAccess: false,
      limit: 0,
    })
    const ids = seen.docs.map((doc) => doc.id)
    expect(ids).toContain(editorInvite.id)
    expect(ids).not.toContain(adminInvite.id)
    await expect(
      payload.update({
        collection: "invites",
        id: adminInvite.id,
        data: { email: users["chief-editor"]!.email },
        user: users["chief-editor"]!,
        overrideAccess: false,
      }),
    ).rejects.toThrow()
  })

  it("caps how long an invite can last", async () => {
    await expect(
      invite(users.admin!, {
        role: "writer",
        expiresAt: new Date(Date.now() + 31 * 86_400_000).toISOString(),
      }),
    ).rejects.toMatchObject({
      data: {
        errors: [expect.objectContaining({ message: expect.stringMatching(/at most 30 days/) })],
      },
    })
  })

  it.each(["writer", "narrator", "member"] as const)("%s can't read invites", async (role) => {
    await expect(
      payload.find({ collection: "invites", user: users[role]!, overrideAccess: false }),
    ).rejects.toThrow()
  })
})

describe("accepting by making an account", () => {
  it("creates the account with the role, signs them in and spends the invite", async () => {
    const made = await invite(users.editor!, { role: "writer" })
    const email = unique()
    const response = await accept({
      token: made.token!,
      intent: "create",
      name: "New Writer",
      email,
      password: PASSWORD,
    })
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe("/admin")
    expect(cookiesFrom(response)).toMatch(/payload-token=/)

    const user = await userByEmail(email)
    expect(user?.roles).toEqual(["writer"])
    expect(user?.name).toBe("New Writer")

    const spent = await payload.findByID({ collection: "invites", id: made.id, depth: 0 })
    expect(spent.acceptedBy).toBe(user!.id)
    expect(spent.acceptedAt).toBeTruthy()

    const again = await accept({
      token: made.token!,
      intent: "create",
      name: "Second",
      email: unique(),
      password: PASSWORD,
    })
    expect(errorOf(again)).toBe("accepted")
  })

  it("lets only one of two simultaneous accepts through", async () => {
    const made = await invite(users.admin!, { role: "editor" })
    const emails = [unique(), unique()]
    const responses = await Promise.all(
      emails.map((email) =>
        accept({ token: made.token!, intent: "create", name: "Racer", email, password: PASSWORD }),
      ),
    )
    expect(responses.map(errorOf).sort()).toEqual(["accepted", null].sort())
    const created = await Promise.all(emails.map(userByEmail))
    expect(created.filter(Boolean)).toHaveLength(1)
  })

  it.each([
    ["expired", { expiresAt: new Date(Date.now() - 1000).toISOString() }],
    ["revoked", { revoked: true }],
  ] as const)("refuses an invite that's %s", async (state, data) => {
    const made = await invite(users.admin!, { role: "writer" })
    await payload.update({ collection: "invites", id: made.id, data })
    const email = unique()
    const response = await accept({
      token: made.token!,
      intent: "create",
      name: "Late",
      email,
      password: PASSWORD,
    })
    expect(errorOf(response)).toBe(state)
    expect(await userByEmail(email)).toBeUndefined()
  })

  it("holds an invite locked to an email to that address", async () => {
    const email = unique()
    const made = await invite(users.admin!, { role: "writer", email })
    const wrong = await accept({
      token: made.token!,
      intent: "create",
      name: "Someone",
      email: unique(),
      password: PASSWORD,
    })
    expect(errorOf(wrong)).toBe("email-mismatch")
    const right = await accept({
      token: made.token!,
      intent: "create",
      name: "Someone",
      email: email.toUpperCase(),
      password: PASSWORD,
    })
    expect(errorOf(right)).toBeNull()
    expect((await userByEmail(email))?.roles).toEqual(["writer"])
  })

  it("refuses a short password, a taken address, a forged form and a bad code", async () => {
    const made = await invite(users.admin!, { role: "writer" })
    const base = { token: made.token!, intent: "create", name: "N", email: unique() }
    expect(errorOf(await accept({ ...base, password: "short" }))).toBe("weak-password")
    expect(errorOf(await accept({ ...base, email: users.member!.email, password: PASSWORD }))).toBe(
      "email-taken",
    )
    const crossSite = await accept(
      { ...base, password: PASSWORD },
      { Origin: "https://evil.example" },
    )
    expect(crossSite.status).toBe(403)
    expect(errorOf(await accept({ ...base, token: "x".repeat(43), password: PASSWORD }))).toBe(
      "invalid",
    )
    const unspent = await payload.findByID({ collection: "invites", id: made.id, depth: 0 })
    expect(unspent.acceptedAt).toBeFalsy()
  })

  it("stops an invite working once its maker can no longer invite to its role", async () => {
    const maker = await createUser("editor")
    const made = await invite(maker, { role: "writer" })
    await payload.update({
      collection: "users",
      id: maker.id,
      data: { roles: ["writer"] },
      context: { disableRevalidate: true },
    })
    const email = unique()
    const response = await accept({
      token: made.token!,
      intent: "create",
      name: "Late",
      email,
      password: PASSWORD,
    })
    expect(errorOf(response)).toBe("revoked")
    expect(await userByEmail(email)).toBeUndefined()
  })

  it("answers 404 while the switch is off", async () => {
    const made = await invite(users.admin!, { role: "writer" })
    await setSwitch(false)
    const response = await accept({
      token: made.token!,
      intent: "create",
      name: "N",
      email: unique(),
      password: PASSWORD,
    })
    expect(response.status).toBe(404)
  })
})

describe("accepting into a signed-in account", () => {
  it("adds the role to a writer's account and keeps the ones they have", async () => {
    const writer = await createUser("writer")
    const { token } = await payload.login({
      collection: "users",
      data: { email: writer.email, password: "test-password" },
    })
    const made = await invite(users.admin!, { role: "editor" })
    const response = await accept(
      { token: made.token!, intent: "accept" },
      { Cookie: `payload-token=${token}` },
    )
    expect(errorOf(response)).toBeNull()
    expect(response.headers.get("location")).toBe("/admin")
    const updated = await payload.findByID({ collection: "users", id: writer.id, depth: 0 })
    expect(updated.roles).toEqual(["writer", "editor"])
  })

  it("asks someone who isn't signed in to sign in", async () => {
    const made = await invite(users.admin!, { role: "writer" })
    expect(errorOf(await accept({ token: made.token!, intent: "accept" }))).toBe("not-signed-in")
  })
})

describe("the invite page", () => {
  it("shows the role's form, or why the invite can't be used", async () => {
    const made = await invite(users.editor!, { role: "narrator", email: "n@example.com" })
    const props = await invitePageProps(requestFor(), ["join", "narrator", made.token!], undefined)
    expect(props).toMatchObject({
      kind: "open",
      role: { value: "narrator", label: "Narrator" },
      email: "n@example.com",
      signedInAs: null,
      action: "/api/invites/accept",
    })

    const withError = await invitePageProps(
      requestFor(),
      ["join", "narrator", made.token!],
      "weak-password",
    )
    expect(withError).toMatchObject({ error: expect.stringMatching(/at least 12/) })

    await expect(
      invitePageProps(requestFor(), ["join", "admin", made.token!], undefined),
    ).rejects.toThrow(`redirect:/admin/join/narrator/${made.token}`)

    await payload.update({ collection: "invites", id: made.id, data: { revoked: true } })
    expect(
      await invitePageProps(requestFor(), ["join", "narrator", made.token!], undefined),
    ).toMatchObject({ kind: "closed", message: expect.stringMatching(/withdrawn/) })
  })

  it("is closed while the switch is off", async () => {
    const made = await invite(users.admin!, { role: "writer" })
    await setSwitch(false)
    expect(
      await invitePageProps(requestFor(), ["join", "writer", made.token!], undefined),
    ).toMatchObject({ kind: "closed" })
  })
})
