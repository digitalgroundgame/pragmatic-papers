import type { Media } from "@/payload-types"

/**
 * The CSS `object-position` that keeps an image's focal point in view when `object-fit: cover`
 * crops it; undefined, the browser's centre, where none is stored.
 */
export const focalPosition = (
  media: Pick<Media, "focalX" | "focalY"> | null | undefined,
): string | undefined =>
  media?.focalX != null && media.focalY != null ? `${media.focalX}% ${media.focalY}%` : undefined
