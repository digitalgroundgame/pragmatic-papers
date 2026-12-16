import { profileImageURL } from "@/collections/Users/avatar"
import type { User } from "@/payload-types"
import { getInitials } from "@/utilities/getInitials"
import type { ServerProps } from "payload"
import React from "react"

import { AvatarChain } from "./AvatarChain"

/**
 * The pictures that can stand for a user, best first: the profile image set on their record,
 * then their saved `avatarUrl`.
 */
export function avatarSources(
  user: Pick<User, "profileImage"> & { avatarUrl?: string | null },
): string[] {
  return [profileImageURL(user.profileImage), user.avatarUrl ?? null].filter(
    (src, index, all): src is string => Boolean(src) && all.indexOf(src) === index,
  )
}

/** Initials for the name, else the address's first letters. */
export function avatarInitials(user: Pick<User, "email" | "name">): string {
  return getInitials(user.name || user.email?.split("@")[0] || "") || "?"
}

/**
 * The admin header's account picture (Payload's `admin.avatar`): profile image, then the saved
 * avatar, then initials.
 */
export async function AdminAvatar({ payload, user }: ServerProps): Promise<React.ReactNode> {
  if (!payload || !user || user.collection !== "users") return null

  // `avatarUrl` is hidden from the API, so read it past field access.
  const record = (await payload
    .findByID({
      collection: "users",
      id: user.id,
      depth: 1,
      select: { email: true, name: true, profileImage: true, avatarUrl: true },
      overrideAccess: true,
    })
    .catch(() => null)) as (User & { avatarUrl?: string | null }) | null
  if (!record) return null

  return <AvatarChain sources={avatarSources(record)} initials={avatarInitials(record)} />
}
