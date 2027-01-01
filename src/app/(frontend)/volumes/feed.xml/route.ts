import { type NextRequest } from "next/server"
import { generateVolumeFeed } from "@/app/(frontend)/feeds/generateRssFeed"
import { cache } from "react"
import { getPayloadClient } from "@/data/payload"
import { FEED_CACHE_CONTROL } from "@/utilities/cacheControl"
import { getSiteName } from "@/data/siteName"

const queryVolumes = cache(async () => {
  const payload = await getPayloadClient()

  const volumes = await payload.find({
    collection: "volumes",
    draft: false,
    limit: 20,
    overrideAccess: false,
    pagination: false,
    where: {
      _status: {
        equals: "published",
      },
    },
    sort: "-publishedAt",
    // volume -> articles -> authors. The feed prints author names, which sit
    // one level deeper than the articles themselves; at depth 1 they arrive as
    // bare IDs and no byline renders.
    depth: 2,
  })

  return volumes.docs || []
})

export async function GET(_request: NextRequest): Promise<Response> {
  const volumes = await queryVolumes()
  const feed = generateVolumeFeed(volumes, await getSiteName())

  return new Response(feed, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": FEED_CACHE_CONTROL,
    },
  })
}

export const dynamic = "force-static"
