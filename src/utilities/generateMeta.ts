import type { Metadata } from "next"
import { mediaVariant } from "@/utilities/mediaVariant"

import type { Article, Interactive, Page, Topic, Volume } from "../payload-types"

import { getMediaUrl } from "./getMediaUrl"
import { getSiteURL } from "./getURL"
import { DEFAULT_DESCRIPTION, mergeOpenGraph } from "./mergeOpenGraph"
import { renamedTitle } from "./siteName"

export const generateMeta = async (args: {
  doc:
    | Partial<Page>
    | Partial<Volume>
    | Partial<Article>
    | Partial<Topic>
    | Partial<Interactive>
    | null
  canonicalPath: string
  siteName: string
}): Promise<Metadata> => {
  const { doc, canonicalPath, siteName } = args
  const ogImage =
    typeof doc?.meta?.image === "object"
      ? getMediaUrl(mediaVariant(doc?.meta?.image, "og")?.url)
      : undefined

  const title = doc?.meta?.title ? renamedTitle(doc.meta.title, siteName) : siteName
  const canonicalUrl = `${getSiteURL()}${canonicalPath}`
  const description = doc?.meta?.description || DEFAULT_DESCRIPTION

  return {
    alternates: {
      canonical: canonicalUrl,
    },
    description,
    openGraph: mergeOpenGraph(siteName, {
      description,
      images: ogImage
        ? [
            {
              url: ogImage,
            },
          ]
        : undefined,
      title,
      url: canonicalUrl,
    }),
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
    title,
  }
}
