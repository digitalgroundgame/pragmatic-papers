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

/**
 * `avatarUrl` is the user's picture wherever the site shows one: their profile image when they
 * have one, else the picture of the first linked account that had one (the SSO plugin saves
 * it only while `avatarUrl` is empty). This keeps it on the profile image: set when the image
 * changes, cleared when it's removed, and filled in on any save of a user whose image isn't
 * in it yet.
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
