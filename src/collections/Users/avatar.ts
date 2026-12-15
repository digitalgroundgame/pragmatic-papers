import { createHash } from "node:crypto"

import type { Media, User } from "@/payload-types"
import { getMediaUrl } from "@/utilities/getMediaUrl"
import { relationshipId } from "@/utilities/relationships"
import type { CollectionAfterChangeHook, CollectionBeforeChangeHook } from "payload"

type ProfileMedia = Pick<Media, "url" | "updatedAt"> & {
  sizes?: { square?: { url?: string | null } | null } | null
}

/** The profile image's square crop, or the image itself. */
export function profileImageURL(image: User["profileImage"] | ProfileMedia): string | null {
  if (!image || typeof image !== "object") return null
  return getMediaUrl(image.sizes?.square?.url ?? image.url, image.updatedAt) || null
}

/** Gravatar's picture for an address, or a 404 when it has none. */
export function gravatarURL(email: string): string {
  const hash = createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
  return `https://www.gravatar.com/avatar/${hash}?s=160&r=g&d=404`
}

/** The address's Gravatar picture, if it has one. Gives up after a few seconds. */
export async function findGravatar(email: string): Promise<string | null> {
  const url = gravatarURL(email)
  try {
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(3000) })
    return response.ok ? url : null
  } catch {
    return null
  }
}

/**
 * `avatarUrl` is the user's picture wherever the site shows one. A new account starts with one
 * found for it, to make setting up easier: a provider's picture for an SSO sign-up, or here,
 * their address's Gravatar. Then their profile image wins, and the SSO plugin fills in a
 * linked account's picture only while it's empty. Once a user removes a picture, nothing
 * puts one back for them.
 */
export const gravatarOnCreate: CollectionBeforeChangeHook<User> = async ({ data, operation }) => {
  const current = data as Partial<User> & { avatarUrl?: string | null }
  if (operation !== "create" || current.avatarUrl || current.profileImage || !current.email) {
    return data
  }
  const avatarUrl = await findGravatar(current.email)
  return avatarUrl ? { ...data, avatarUrl } : data
}

/**
 * Keeps `avatarUrl` on the profile image: set when the image changes, cleared when it's
 * removed, and filled in on any save of a user whose image isn't in it yet.
 */
export const storeProfileImageURL: CollectionBeforeChangeHook<User> = async ({
  data,
  originalDoc,
  req,
}) => {
  const image = "profileImage" in data ? data.profileImage : originalDoc?.profileImage
  const id = relationshipId(image ?? null)
  const previous = relationshipId(originalDoc?.profileImage ?? null)
  const avatarUrl = (originalDoc as { avatarUrl?: string | null } | undefined)?.avatarUrl
  if (id === null) return previous === null ? data : { ...data, avatarUrl: null }
  if (id === previous && avatarUrl) return data

  const media = await req.payload.findByID({
    collection: "media",
    id,
    // `url` is worked out from `filename` as the media is read.
    select: {
      url: true,
      filename: true,
      updatedAt: true,
      sizes: { square: { url: true, filename: true } },
    },
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  return { ...data, avatarUrl: media ? profileImageURL(media as ProfileMedia) : null }
}

/** A saved media file's new URL, for every user whose profile image it is. */
export const updateProfileImageURLs: CollectionAfterChangeHook<Media> = async ({
  doc,
  operation,
  req,
}) => {
  if (operation !== "update") return doc
  const url = profileImageURL(doc)
  await req.payload.update({
    collection: "users",
    where: { profileImage: { equals: doc.id }, avatarUrl: { not_equals: url } },
    data: { avatarUrl: url } as Partial<User>,
    depth: 0,
    overrideAccess: true,
    context: { disableRevalidate: true },
    req,
  })
  return doc
}
