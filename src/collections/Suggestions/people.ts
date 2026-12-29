import { isEditor } from "@/access/roles"
import { avatarSources } from "@/collections/Users/avatar"
import type { User } from "@/payload-types"
import { staffBadge } from "@/plugins/staffBadge"
import { getInitials } from "@/utilities/getInitials"
import { selectVariants } from "@/utilities/mediaVariant"

/** Whoever raised or answered a suggestion, as its card shows them. */
export interface SuggestionPerson {
  name: string
  initials: string
  /** Picture URLs, best first. */
  avatars: string[]
  /** Their most senior staff role; absent once they've left the staff. */
  role: { key: string; label: string; edits: boolean } | null
}

/** The user fields `suggestionPerson` reads. `avatarUrl` is closed to the API, so read past access. */
export const SUGGESTION_PERSON_FIELDS = {
  name: true,
  roles: true,
  profileImage: true,
  avatarUrl: true,
} as const

/** What a person's `profileImage` needs for its URL. With S3, that's built from `_objectKey`. */
export const SUGGESTION_AVATAR_FIELDS = {
  url: true,
  filename: true,
  _objectKey: true,
  updatedAt: true,
  ...selectVariants("square"),
} as const

export function suggestionPerson(user: unknown): SuggestionPerson | null {
  if (!user || typeof user !== "object") return null
  const { name, roles } = user as User
  const badge = staffBadge(roles)
  return {
    name: name ?? "",
    initials: getInitials(name ?? "") || "?",
    avatars: avatarSources(user as User),
    role: badge?.key ? { key: badge.key, label: badge.label, edits: isEditor(user as User) } : null,
  }
}
