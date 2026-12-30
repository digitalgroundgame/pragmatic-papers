import type {
  CollectionBeforeChangeHook,
  Field,
  FieldHook,
  SelectField,
  SelectFieldValidation,
} from "payload"
import { describe, expect, it, vi } from "vitest"

import { invitesCollection, newToken } from "../collection"
import { resolveInvitesConfig } from "../config"
import type { InvitesPluginConfig, InviteUser } from "../types"

const RANK: Record<string, number> = { admin: 3, editor: 2, writer: 1, narrator: 1 }
const isChief = (user: InviteUser | null | undefined) =>
  ((user?.roles as string[] | undefined) ?? []).includes("chief")
const top = (user: InviteUser | null | undefined) =>
  Math.max(0, ...((user?.roles as string[] | undefined) ?? []).map((r) => RANK[r] ?? 0))

const options: InvitesPluginConfig = {
  roles: [
    { value: "writer", label: "Writer", description: "Writes." },
    { value: "editor", label: "Editor", description: "Edits." },
    { value: "admin", label: "Admin", description: "Runs it." },
  ],
  // Like the site's: admins up to their own role, editors below theirs.
  canInvite: (user, role) =>
    isChief(user)
      ? RANK[role]! <= 2
      : top(user) === 3
        ? RANK[role]! <= 3
        : top(user) === 2 && RANK[role]! < 2,
  isManager: (user) => top(user) === 3 || isChief(user),
  baseURL: () => "https://example.com/",
}

const config = resolveInvitesConfig(options)

const collection = invitesCollection(config)
const fieldNamed = (name: string) =>
  collection.fields.find((field: Field) => "name" in field && field.name === name)!

const admin = { id: 1, roles: ["admin"] }
/** A manager who can't invite to every role, like a chief editor. */
const chief = { id: 4, roles: ["chief"] }
const editor = { id: 2, roles: ["editor"] }
const writer = { id: 3, roles: ["writer"] }

const access = (rule: "create" | "read" | "update" | "delete", user: InviteUser | null) =>
  collection.access![rule]!({ req: { user } } as never)

const hooks = collection.hooks!.beforeChange! as CollectionBeforeChangeHook[]
const stampNew = hooks[0]!
const freezeAccepted = hooks[1]!

describe("invites collection access", () => {
  it("lets anyone who can invite to some role create; nobody else", () => {
    expect(access("create", admin)).toBe(true)
    expect(access("create", editor)).toBe(true)
    expect(access("create", writer)).toBe(false)
    expect(access("create", null)).toBe(false)
  })

  it.each(["read", "update", "delete"] as const)(
    "%s: managers get every invite, inviters their own",
    (rule) => {
      expect(access(rule, admin)).toBe(true)
      expect(access(rule, editor)).toEqual({ createdBy: { equals: 2 } })
      expect(access(rule, writer)).toBe(false)
      expect(access(rule, null)).toBe(false)
    },
  )

  it("shows a manager others' invites only for roles they can invite to", () => {
    expect(access("update", chief)).toEqual({
      or: [{ createdBy: { equals: 4 } }, { role: { in: ["writer", "editor"] } }],
    })
  })
})

describe("invite role", () => {
  const role = fieldNamed("role") as SelectField
  const validate = role.validate as SelectFieldValidation
  const check = (value: unknown, user: InviteUser | null, previousValue?: string) =>
    validate(value as string, { req: { user }, previousValue } as never)

  it("offers each user only the roles they can invite to", () => {
    const offered = (user: InviteUser) =>
      (role.filterOptions as (args: unknown) => SelectField["options"])({
        options: role.options,
        req: { user },
      }).map((option) => (typeof option === "string" ? option : option.value))
    expect(offered(admin)).toEqual(["writer", "editor", "admin"])
    expect(offered(editor)).toEqual(["writer"])
    expect(offered(writer)).toEqual([])
  })

  it("refuses a role above the user, an unknown role, or none", () => {
    expect(check("writer", editor)).toBe(true)
    expect(check("admin", editor)).toBe("You can't invite someone to that role.")
    expect(check("owner", admin)).toBe("That role can't be invited.")
    expect(check("", admin)).toBe("Choose a role.")
  })

  it("lets someone save an invite whose role they didn't change", () => {
    expect(check("admin", editor, "admin")).toBe(true)
  })
})

describe("invite hooks", () => {
  it("stamps a new invite with a fresh code and its maker, ignoring what was sent", async () => {
    const data = await stampNew({
      data: { token: "mine", createdBy: 1, acceptedAt: "now", acceptedBy: 5, role: "writer" },
      operation: "create",
      req: { user: editor },
    } as never)
    expect(data).toMatchObject({ createdBy: 2, acceptedAt: null, acceptedBy: null })
    expect(data.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(data.token).not.toBe("mine")
  })

  it("leaves updates alone", async () => {
    const data = { invitee: "Pat" }
    expect(await stampNew({ data, operation: "update", req: { user: editor } } as never)).toBe(data)
  })

  it("keeps an accepted invite's terms; only its note changes", async () => {
    const originalDoc = {
      role: "writer",
      email: null,
      expiresAt: "2026-12-22T00:00:00Z",
      revoked: false,
      acceptedAt: "2026-12-16T00:00:00Z",
    }
    const data = await freezeAccepted({
      data: { invitee: "Pat (writer)", role: "admin", revoked: true, expiresAt: "2099-01-01" },
      originalDoc,
      operation: "update",
    } as never)
    expect(data).toEqual({
      invitee: "Pat (writer)",
      role: "writer",
      email: null,
      expiresAt: "2026-12-22T00:00:00Z",
      revoked: false,
    })
  })

  it("lets an open invite change", async () => {
    const data = { role: "editor" }
    expect(
      await freezeAccepted({
        data,
        originalDoc: { acceptedAt: null },
        operation: "update",
      } as never),
    ).toBe(data)
    expect(await freezeAccepted({ data, operation: "create" } as never)).toBe(data)
  })
})

describe("invite fields", () => {
  it("shows the link to send once the invite has a code", () => {
    const link = fieldNamed("link") as Field & { hooks: { afterRead: FieldHook[] } }
    const read = (siblingData: object) =>
      link.hooks.afterRead[0]!({
        siblingData,
        req: { payload: { config: { routes: { admin: "/admin" } } } },
      } as never)
    expect(read({ token: "abc", role: "editor" })).toBe("https://example.com/admin/join/editor/abc")
    expect(read({ role: "editor" })).toBeNull()
  })

  it("shows the link only once there's a code", () => {
    const condition = (
      fieldNamed("link") as Field & { admin: { condition: (d: object) => boolean } }
    ).admin.condition
    expect(condition({ token: "abc" })).toBe(true)
    expect(condition({})).toBe(false)
  })

  it.each(["token", "createdBy", "acceptedBy", "acceptedAt"])(
    "keeps %s out of anyone's hands but the server's",
    (name) => {
      const rules = (
        fieldNamed(name) as Field & { access: Record<string, (args: unknown) => boolean> }
      ).access
      expect(rules.update!({} as never)).toBe(false)
      if (rules.create) expect(rules.create({} as never)).toBe(false)
    },
  )

  it("caps how long an invite can last", () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z") })
    const validate = (fieldNamed("expiresAt") as Field & { validate: (v: unknown) => unknown })
      .validate
    expect(validate("2027-01-14T12:00:00.000Z")).toBe(true)
    expect(validate("2027-01-14T12:00:01.000Z")).toBe("An invite can last at most 30 days.")
    expect(validate(null)).toBe("Choose when it expires.")
    vi.useRealTimers()
  })

  it("expires a week from when it's made", () => {
    vi.useFakeTimers({ now: new Date("2026-12-15T12:00:00Z") })
    const expires = fieldNamed("expiresAt") as Field & { defaultValue: () => string }
    expect(expires.defaultValue()).toBe("2026-12-22T12:00:00.000Z")
    vi.useRealTimers()
  })

  it("makes codes that don't repeat", () => {
    expect(new Set(Array.from({ length: 50 }, newToken)).size).toBe(50)
  })
})

describe("resolveInvitesConfig", () => {
  it("fills in defaults and reads the switch", async () => {
    const enabled = vi.fn(async () => false)
    const resolved = resolveInvitesConfig({ ...options, enabled })
    expect(resolved).toMatchObject({ usersSlug: "users", rolesField: "roles", expiryDays: 7 })
    expect(await resolved.enabled({ payload: {} } as never)).toBe(false)
    const off = resolveInvitesConfig({ ...options, disabled: true })
    expect(await off.enabled({ payload: {} } as never)).toBe(false)
    expect(
      await resolveInvitesConfig({ ...options, enabled: undefined }).currentUser({
        user: { id: 4 },
      } as never),
    ).toEqual({ id: 4 })
  })
})
