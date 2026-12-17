import type { ImageProps } from "next/image"
import React from "react"

import { getMediaUrl } from "@/utilities/getMediaUrl"
import { cn } from "@/utilities/utils"
import type { ImageMediaType } from "../types"
import { CachedCopyImage } from "./CachedCopyImage"

export interface CMSImageProps extends Omit<ImageProps, "src" | "alt" | "width" | "height"> {
  media: ImageMediaType
  containerClassName?: string
}

/**
 * An image from the Media collection, through next/image.
 *
 * Locally-stored media (Payload local storage) has relative URLs like `/api/media/file/...`.
 * getMediaUrl() passes these through as-is so next/image handles them internally — no upstream
 * HTTP fetch, no private-IP SSRF block. External CDN URLs (Supabase, S3) are absolute and must
 * be allowed via remotePatterns in next.config.ts.
 *
 * Always the original upload, never one of Payload's `sizes`: next/image resizes it to the
 * width the layout needs, so the same picture at the same width is one URL on every page and
 * the browser reuses it. Frames crop with `object-cover` at the focal point. Where this page
 * already loaded the picture at another width, that copy stands in for the blur.
 */
export const CMSImage: React.FC<CMSImageProps> = ({
  media,
  sizes,
  className,
  quality = 80,
  preload,
  loading,
  fill,
  style,
  ...props
}) => {
  if (!media.url) return null
  const src = getMediaUrl(media.url, media.updatedAt)
  // Editors can't upload an image without alt text (`validateAlt`), but images from before
  // that check, and remote images shaped into a `Media`, may have none.
  const alt = media.alt || ""
  let width = media.width ?? undefined
  let height = media.height ?? undefined
  // Blur only over a preview derived from this image. Uploads get one from the
  // `generateBlurDataUrl` hook; media we never held the bytes for — a remote
  // image shaped into a `Media`, as the Merch block does — has none, and a
  // stand-in blob would be a picture of something else entirely. It would also
  // be a fixed colour, which flashes wrong in one of the two themes and shows
  // straight through a transparent PNG. With no placeholder, whatever the
  // layout puts behind the image shows instead — a themed `bg-*` on the
  // container, in our cases, which is correct in both themes for free.
  const blurDataURL = media.blurDataURL ?? undefined
  loading = preload !== undefined ? undefined : loading // loading and preload are mutually exclusive

  if (fill) {
    width = undefined
    height = undefined
  }

  const objectPosition =
    media.focalX != null && media.focalY != null ? `${media.focalX}% ${media.focalY}%` : undefined

  style = objectPosition ? { ...style, objectPosition } : style

  return (
    <CachedCopyImage
      {...props}
      style={style}
      className={cn("rounded-sm", className)}
      src={src}
      alt={alt}
      width={width}
      height={height}
      fill={fill}
      sizes={sizes}
      quality={quality}
      preload={preload}
      fetchPriority={preload ? "high" : undefined}
      loading={loading}
      placeholder={blurDataURL ? "blur" : "empty"}
      blurDataURL={blurDataURL}
    />
  )
}
