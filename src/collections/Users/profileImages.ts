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
 * Keeps `profileImageUrl` matching the profile image, so what lists users (comments) shows it
 * without reading the media. Any save fills it in for a user who has an image but no URL yet.
 */
export const storeProfileImageURL: CollectionBeforeChangeHook<User> = async ({
  data,
  originalDoc,
  req,
}) => {
  const image = "profileImage" in data ? data.profileImage : originalDoc?.profileImage
  const id = relationshipId(image ?? null)
  const unchanged = id === relationshipId(originalDoc?.profileImage ?? null)
  if (unchanged && (id === null || originalDoc?.profileImageUrl)) return data

  if (id === null) return { ...data, profileImageUrl: null }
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
  return { ...data, profileImageUrl: media ? profileImageURL(media as ProfileMedia) : null }
}

/** A saved media file's new URL for every user whose profile image it is. */
export const updateProfileImageURLs: CollectionAfterChangeHook<Media> = async ({
  doc,
  operation,
  req,
}) => {
  if (operation !== "update") return doc
  const url = profileImageURL(doc)
  await req.payload.update({
    collection: "users",
    where: { profileImage: { equals: doc.id }, profileImageUrl: { not_equals: url } },
    data: { profileImageUrl: url },
    depth: 0,
    overrideAccess: true,
    context: { disableRevalidate: true },
    req,
  })
  return doc
}
