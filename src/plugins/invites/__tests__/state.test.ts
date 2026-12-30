import { describe, expect, it } from "vitest"

import { withArticle } from "../components/InvitePage"
import {
  ERROR_MESSAGES,
  expiryFrom,
  inviteState,
  isAcceptError,
  isTokenShaped,
  joinPath,
  joinURL,
  rolesAfterAccepting,
  rolesOf,
  sameEmail,
} from "../state"
import type { InviteDoc } from "../types"

const now = new Date("2026-12-15T12:00:00Z")
const invite = (data: Partial<InviteDoc> = {}): InviteDoc => ({
  id: 1,
  role: "writer",
  token: "t".repeat(43),
  expiresAt: "2026-12-22T12:00:00Z",
  ...data,
})

describe("inviteState", () => {
  it("is open until it expires, is revoked or is used", () => {
    expect(inviteState(invite(), now)).toBe("open")
    expect(inviteState(invite({ expiresAt: now.toISOString() }), now)).toBe("expired")
    expect(inviteState(invite({ revoked: true }), now)).toBe("revoked")
    expect(inviteState(invite({ acceptedAt: "2026-12-16T00:00:00Z", revoked: true }), now)).toBe(
      "accepted",
    )
  })

  it("has a message for every state the page can show", () => {
    for (const state of ["accepted", "revoked", "expired"] as const) {
      expect(ERROR_MESSAGES[state]).toBeTruthy()
      expect(isAcceptError(state)).toBe(true)
    }
    expect(isAcceptError("open")).toBe(false)
    expect(isAcceptError("toString")).toBe(false)
  })
})

describe("links", () => {
  it("puts the role and code under the admin", () => {
    expect(joinPath("/admin", "chief-editor", "abc")).toBe("/admin/join/chief-editor/abc")
    expect(joinPath("/", "writer", "abc")).toBe("/join/writer/abc")
    expect(joinURL({ baseURL: () => "https://example.com/" }, "/admin", "writer", "abc")).toBe(
      "https://example.com/admin/join/writer/abc",
    )
  })

  it("accepts only codes shaped like the ones it makes", () => {
    expect(isTokenShaped("A1_-".repeat(10))).toBe(true)
    expect(isTokenShaped("short")).toBe(false)
    expect(isTokenShaped("../../etc/passwd/".repeat(3))).toBe(false)
    expect(isTokenShaped(undefined)).toBe(false)
  })

  it("expires a week on by default", () => {
    expect(expiryFrom(now, 7)).toBe("2026-12-22T12:00:00.000Z")
  })
})

describe("roles", () => {
  it("adds the invited role and drops member", () => {
    expect(rolesAfterAccepting(["member"], "writer")).toEqual(["writer"])
    expect(rolesAfterAccepting(["writer"], "editor")).toEqual(["writer", "editor"])
    expect(rolesAfterAccepting(["writer"], "writer")).toEqual(["writer"])
  })

  it("reads stored roles, ignoring anything else", () => {
    expect(rolesOf({ id: 1, roles: ["writer", 3] }, "roles")).toEqual(["writer"])
    expect(rolesOf({ id: 1 }, "roles")).toEqual([])
  })

  it("compares emails without case or spaces", () => {
    expect(sameEmail(" A@Example.com", "a@example.com")).toBe(true)
    expect(sameEmail("a@example.com", null)).toBe(false)
  })

  it("names the role with its article", () => {
    expect(withArticle("Writer")).toBe("a writer")
    expect(withArticle("Editor")).toBe("an editor")
    expect(withArticle("Admin")).toBe("an admin")
  })
})
