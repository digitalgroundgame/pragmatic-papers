import { isEditor } from "@/access/roles"
import type { User } from "@/payload-types"
import { staffBadge } from "@/plugins/staffBadge"
import { getInitials } from "@/utilities/getInitials"

/** Whoever raised or answered a suggestion, as its card shows them. */
export interface SuggestionPerson {
  name: string
  initials: string
  avatarUrl: string | null
  /** Their most senior staff role; absent once they've left the staff. */
  role: { key: string; label: string; edits: boolean } | null
}

/** The user fields `suggestionPerson` reads. `avatarUrl` is closed to the API, so read past access. */
export const SUGGESTION_PERSON_FIELDS = { name: true, roles: true, avatarUrl: true } as const

export function suggestionPerson(user: unknown): SuggestionPerson | null {
  if (!user || typeof user !== "object") return null
  const { name, roles, avatarUrl } = user as User & { avatarUrl?: string | null }
  const badge = staffBadge(roles)
  return {
    name: name ?? "",
    initials: getInitials(name ?? "") || "?",
    avatarUrl: avatarUrl ?? null,
    role: badge?.key ? { key: badge.key, label: badge.label, edits: isEditor(user as User) } : null,
  }
}
