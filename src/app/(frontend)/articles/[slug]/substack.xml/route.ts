import { generateSubstackFeed } from "@/app/(frontend)/articles/_substack/generateSubstackFeed"
import {
  querySyndicatedArticleBySlug,
  querySyndicatedArticles,
} from "@/app/(frontend)/articles/_substack/queries"
import { FEED_CACHE_CONTROL } from "@/utilities/cacheControl"
import { getSiteName } from "@/data/siteName"

interface Args {
  params: Promise<{ slug: string }>
}

/**
 * A feed holding one article, so an editor can import exactly that post into
 * Substack without re-importing everything else in `/articles/substack.xml`.
 */
export async function GET(_request: Request, { params }: Args): Promise<Response> {
  const { slug } = await params
  const article = await querySyndicatedArticleBySlug(decodeURIComponent(slug))

  if (!article) {
    return new Response("Not found", { status: 404 })
  }

  return new Response(generateSubstackFeed([article], await getSiteName()), {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": FEED_CACHE_CONTROL,
    },
  })
}

export async function generateStaticParams(): Promise<{ slug: string }[]> {
  const articles = await querySyndicatedArticles()
  return articles.map(({ slug }) => ({ slug }))
}

export const dynamic = "force-static"
