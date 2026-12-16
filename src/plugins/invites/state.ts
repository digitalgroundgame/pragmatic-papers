import type { InviteDoc, InviteUser, ResolvedInvitesConfig } from "./types"

export const INVITES_SLUG = "invites"

/** Where invite pages live in the admin: `<admin>/join/<role>/<token>`. */
export const JOIN_PATH = "/join"

/** The accept endpoint, under the collection's REST path. */
export const ACCEPT_PATH = "/accept"

export const MIN_PASSWORD_LENGTH = 12

export const isTokenShaped = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(value)

export type InviteState = "open" | "accepted" | "revoked" | "expired"

/** Whether an invite can still be accepted, and why not. */
export function inviteState(invite: InviteDoc, now = new Date()): InviteState {
  if (invite.acceptedAt) return "accepted"
  if (invite.revoked) return "revoked"
  if (new Date(invite.expiresAt).getTime() <= now.getTime()) return "expired"
  return "open"
}

/** When an invite made now runs out. */
export const expiryFrom = (now: Date, days: number): string =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString()

/** The page an invite opens, relative to the site. */
export const joinPath = (adminRoute: string, role: string, token: string): string =>
  `${adminRoute === "/" ? "" : adminRoute}${JOIN_PATH}/${encodeURIComponent(role)}/${token}`

/** The link someone is sent. */
export const joinURL = (
  config: Pick<ResolvedInvitesConfig, "baseURL">,
  adminRoute: string,
  role: string,
  token: string,
): string => `${config.baseURL().replace(/\/$/, "")}${joinPath(adminRoute, role, token)}`

export const sameEmail = (a: unknown, b: unknown): boolean =>
  typeof a === "string" &&
  typeof b === "string" &&
  a.trim().toLowerCase() === b.trim().toLowerCase()

/** The user's roles, as stored. */
export const rolesOf = (user: InviteUser, field: string): string[] => {
  const roles = user[field]
  return Array.isArray(roles) ? roles.filter((r): r is string => typeof r === "string") : []
}

/**
 * The roles a user has once they accept `role`: it's added, and `member` (a reader's role)
 * goes, since staff roles cover what it gives. Roles they already hold stay.
 */
export const rolesAfterAccepting = (current: string[], role: string): string[] => [
  ...current.filter((r) => r !== "member" && r !== role),
  role,
]

export type AcceptError =
  | "invalid"
  | "accepted"
  | "revoked"
  | "expired"
  | "email-mismatch"
  | "email-taken"
  | "missing-fields"
  | "weak-password"
  | "not-signed-in"
  | "failed"

/** What the invite page says for each error the accept endpoint sends it back with. */
export const ERROR_MESSAGES: Record<AcceptError, string> = {
  invalid: "This invite link isn't valid. Check you copied all of it.",
  accepted: "This invite has already been used.",
  revoked: "This invite was withdrawn. Ask whoever sent it for a new one.",
  expired: "This invite has expired. Ask whoever sent it for a new one.",
  "email-mismatch": "This invite is for a different email address.",
  "email-taken":
    "An account already uses that email address. Sign in to it, then open this link again to accept.",
  "missing-fields": "Fill in your name, email address and password.",
  "weak-password": `Choose a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
  "not-signed-in": "Your session ended. Sign in again, then accept.",
  failed: "Something went wrong creating your account. Try again in a moment.",
}

export const isAcceptError = (value: unknown): value is AcceptError =>
  typeof value === "string" && Object.hasOwn(ERROR_MESSAGES, value)
