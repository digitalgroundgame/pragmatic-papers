import { generateSubstackFeed } from "@/app/(frontend)/articles/_substack/generateSubstackFeed"
import { querySyndicatedArticles } from "@/app/(frontend)/articles/_substack/queries"
import { FEED_CACHE_CONTROL } from "@/utilities/cacheControl"
import { getSiteName } from "@/data/siteName"

export async function GET(): Promise<Response> {
  const articles = await querySyndicatedArticles()

  return new Response(generateSubstackFeed(articles, await getSiteName()), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": FEED_CACHE_CONTROL,
    },
  })
}

export const dynamic = "force-static"
