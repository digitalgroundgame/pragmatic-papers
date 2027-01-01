import { type NextRequest } from "next/server"
import { generateArticleFeed } from "@/app/(frontend)/feeds/generateRssFeed"
import { cache } from "react"
import { getPayloadClient } from "@/data/payload"
import { FEED_CACHE_CONTROL } from "@/utilities/cacheControl"
import { getSiteName } from "@/data/siteName"

const queryArticles = cache(async () => {
  const payload = await getPayloadClient()

  const articles = await payload.find({
    collection: "articles",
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
  })

  return articles.docs || []
})

export async function GET(_request: NextRequest): Promise<Response> {
  const articles = await queryArticles()
  const feed = generateArticleFeed(articles, await getSiteName())

  return new Response(feed, {
    headers: {
      "Content-Type": "application/xml",
      "Cache-Control": FEED_CACHE_CONTROL,
    },
  })
}

export const dynamic = "force-static"
