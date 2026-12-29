import type { TextField } from "payload"

import { STAFF_BADGES, staffBadge } from "@/plugins/staffBadge"

export const CARD_ROLE_FIELD = "cardRole"

/** The staff roles a user can put on their card, most senior first. One role is no choice. */
export function cardRolesFor(user: Record<string, unknown>): string[] {
  const { roles } = user
  if (!Array.isArray(roles)) return []
  const held = STAFF_BADGES.map(([role]) => role).filter((role) => roles.includes(role))
  return held.length > 1 ? held : []
}

export const cardRoleLabel = (role: string): string => staffBadge([role])?.label ?? role

/**
 * What the card calls this user: the role they picked while they still hold it, or their most
 * senior one. Null for a reader.
 */
export function cardRole(user: Record<string, unknown>): string | null {
  const picked = user[CARD_ROLE_FIELD]
  return typeof picked === "string" && cardRolesFor(user).includes(picked)
    ? cardRoleLabel(picked)
    : (staffBadge(user.roles)?.label ?? null)
}

/** The role each user picked. Only the account page's endpoint reads and sets it. */
export const cardRoleField: TextField = {
  name: CARD_ROLE_FIELD,
  type: "text",
  access: { create: () => false, read: () => false, update: () => false },
  admin: { hidden: true },
}
