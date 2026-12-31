import { getServerSideSitemap } from "next-sitemap"
import { unstable_cache } from "next/cache"

import { getPayloadClient } from "@/data/payload"
import { getSiteURL } from "@/utilities/getURL"
import { DAY_MS } from "@/utilities/time"
import { getSiteName } from "@/data/siteName"

// Google News reads only articles from the last two days, and asks that older ones leave the
// news sitemap: https://developers.google.com/search/docs/crawling-indexing/sitemaps/news-sitemap
const NEWS_WINDOW_MS = 2 * DAY_MS
// Google News reads at most 1,000 `news:news` entries from one sitemap (same page). Newest
// first, so a busy two days keeps the latest.
const MAX_NEWS_ENTRIES = 1000

const getNewsSitemap = unstable_cache(
  async (publicationName: string) => {
    const payload = await getPayloadClient()
    const siteUrl = getSiteURL()

    const { docs } = await payload.find({
      collection: "articles",
      overrideAccess: false,
      draft: false,
      depth: 0,
      limit: MAX_NEWS_ENTRIES,
      pagination: false,
      sort: "-publishedAt",
      where: {
        _status: { equals: "published" },
        publishedAt: { greater_than_equal: new Date(Date.now() - NEWS_WINDOW_MS).toISOString() },
      },
      select: {
        slug: true,
        title: true,
        publishedAt: true,
        contentUpdatedAt: true,
      },
    })

    return docs.flatMap((article) =>
      article.slug && article.publishedAt
        ? [
            {
              loc: `${siteUrl}/articles/${article.slug}`,
              lastmod: article.contentUpdatedAt ?? undefined,
              news: {
                title: article.title,
                publicationName,
                publicationLanguage: "en",
                date: article.publishedAt,
              },
            },
          ]
        : [],
    )
  },
  ["articles-news-sitemap"],
  // Publishing an article refreshes it at once; the hour lets articles age out of the window.
  { tags: ["articles-sitemap"], revalidate: 3600 },
)

/**
 * /articles/news-sitemap.xml: the Google News sitemap, articles published in the last two days.
 * A route handler rather than a `sitemap.ts`, which can't write the `news:` tags. Every article
 * is in /articles/sitemap.xml.
 */
export async function GET(): Promise<Response> {
  return getServerSideSitemap(await getNewsSitemap(await getSiteName()))
}
