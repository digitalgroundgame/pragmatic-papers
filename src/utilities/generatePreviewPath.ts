import type { PayloadRequest } from "payload"

import { docPath, type RoutedCollection } from "./routes"

interface Props {
  collection: RoutedCollection
  slug: string
  req: PayloadRequest
}

export const generatePreviewPath = ({ collection, slug }: Props): string | null => {
  // Allow empty strings, e.g. for the homepage
  if (slug === undefined || slug === null) {
    return null
  }
  // Encode to support slugs with special characters
  const encodedSlug = encodeURIComponent(slug)

  const encodedParams = new URLSearchParams({
    slug: encodedSlug,
    collection,
    // The home page previews at `/`, where it's served, rather than through `/home`'s redirect.
    path: docPath(collection, encodedSlug),
    previewSecret: process.env.PREVIEW_SECRET || "",
  })

  const url = `/next/preview?${encodedParams.toString()}`

  return url
}
