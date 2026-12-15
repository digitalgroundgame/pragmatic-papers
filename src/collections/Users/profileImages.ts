import type { Media, User } from "@/payload-types"
import { getMediaUrl } from "@/utilities/getMediaUrl"
import { relationshipId } from "@/utilities/relationships"
import type { PayloadRequest } from "payload"

type ProfileMedia = Pick<Media, "url" | "updatedAt"> & {
  sizes?: { square?: { url?: string | null } | null } | null
}

/** The profile image's square crop, or the image itself. */
export function profileImageURL(image: User["profileImage"] | ProfileMedia): string | null {
  if (!image || typeof image !== "object") return null
  return getMediaUrl(image.sizes?.square?.url ?? image.url, image.updatedAt) || null
}

/**
 * Each user's profile image URL, by user ID, for users whose profile image may be only an ID
 * (a row read at depth 0). One query for all of them.
 */
export async function profileImagesFor(
  users: { id: number | string; profileImage?: unknown }[],
  req: Pick<PayloadRequest, "payload">,
): Promise<Map<string, string>> {
  const images = new Map<string, string>()
  const wanted = new Map<string, string[]>()
  for (const user of users) {
    const image = user.profileImage as User["profileImage"]
    const resolved = profileImageURL(image)
    if (resolved) {
      images.set(String(user.id), resolved)
      continue
    }
    const id = relationshipId(image)
    if (id === null) continue
    wanted.set(String(id), [...(wanted.get(String(id)) ?? []), String(user.id)])
  }
  if (wanted.size === 0) return images

  const { docs } = await req.payload.find({
    collection: "media",
    where: { id: { in: [...wanted.keys()] } },
    select: { url: true, updatedAt: true, sizes: { square: { url: true } } },
    depth: 0,
    limit: wanted.size,
    pagination: false,
    overrideAccess: true,
  })
  for (const media of docs) {
    const url = profileImageURL(media as ProfileMedia)
    if (!url) continue
    for (const userId of wanted.get(String(media.id)) ?? []) images.set(userId, url)
  }
  return images
}
