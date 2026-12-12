import type { Metadata } from "next"
import { getSiteURL } from "./getURL"
import { SITE_NAME } from "./siteName"

export const DEFAULT_DESCRIPTION =
  "Pragmatic, community-driven articles focusing on news, politics, economics, and more."

const defaultOpenGraph: Metadata["openGraph"] = {
  type: "website",
  description: DEFAULT_DESCRIPTION,
  images: [
    {
      url: `${getSiteURL()}/the-pragmatic-papers-opengraph-image.png`,
      alt: `Pragmatic Papers icon: a large white "P" on the left, paired with a white panel on the right containing the wordmark "The Pragmatic Papers" in bold condensed type — all on an orange-red background.`,
    },
  ],
  siteName: SITE_NAME,
  title: SITE_NAME,
}

export const mergeOpenGraph = (og?: Metadata["openGraph"]): Metadata["openGraph"] => {
  const images = og?.images
  const hasImages = Array.isArray(images) ? images.length > 0 : Boolean(images)

  return {
    ...defaultOpenGraph,
    ...og,
    images: hasImages ? images : defaultOpenGraph.images,
  }
}
