import { createHash } from "node:crypto"
import { mediaVariant, selectVariants } from "@/utilities/mediaVariant"

import type { Media, User } from "@/payload-types"
import { getMediaUrl } from "@/utilities/getMediaUrl"
import { relationshipId } from "@/utilities/relationships"
import { reqForNestedWrite } from "@/utilities/reqForNestedWrite"
import type { CollectionAfterChangeHook, CollectionBeforeChangeHook } from "payload"

type ProfileMedia = Pick<Media, "url" | "updatedAt"> & Parameters<typeof mediaVariant>[0]

/**
 * The media fields `profileImageURL` needs. Each URL is worked out as the media is read: from
 * `filename`, and with S3 from `_objectKey` too (an admin upload's folder), so a select without
 * it loses the folder.
 */
export const PROFILE_IMAGE_SELECT = {
  url: true,
  filename: true,
  _objectKey: true,
  updatedAt: true,
  ...selectVariants("square"),
} as const

/** The profile image's square crop, or the image itself. */
export function profileImageURL(image: User["profileImage"] | ProfileMedia): string | null {
  if (!image || typeof image !== "object") return null
  return getMediaUrl(mediaVariant(image, "square")?.url ?? image.url, image.updatedAt) || null
}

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
 * puts one back for them. `context.skipGravatar` skips the lookup (the seed).
 */
export const gravatarOnCreate: CollectionBeforeChangeHook<User> = async ({
  context,
  data,
  operation,
}) => {
  const current = data as Partial<User> & { avatarUrl?: string | null }
  if (
    operation !== "create" ||
    context?.skipGravatar ||
    current.avatarUrl ||
    current.profileImage ||
    !current.email
  ) {
    return data
  }
  const avatarUrl = await findGravatar(current.email)
  return avatarUrl ? { ...data, avatarUrl } : data
}

/**
 * Keeps `avatarUrl` on the profile image: rewritten from it on every save of a user who has
 * one (replacing a linked account's picture), and cleared when it's removed.
 */
export const storeProfileImageURL: CollectionBeforeChangeHook<User> = async ({
  data,
  originalDoc,
  req,
}) => {
  const image = "profileImage" in data ? data.profileImage : originalDoc?.profileImage
  const id = relationshipId(image ?? null)
  const previous = relationshipId(originalDoc?.profileImage ?? null)
  if (id === null) return previous === null ? data : { ...data, avatarUrl: null }

  const media = await req.payload.findByID({
    collection: "media",
    id,
    select: PROFILE_IMAGE_SELECT,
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
    req: reqForNestedWrite(req),
  })
  return doc
}
