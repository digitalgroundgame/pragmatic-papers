import type { Article, Media } from "@/payload-types"
import { type NextRequest } from "next/server"
import { getPayloadClient } from "@/data/payload"

export interface RecommendedArticleCandidate {
  slug: string
  title: string
  metaImage: (Media & { mimeType: `image/${string}` }) | null
  metaDescription: string | null
  publishedAt: string | null
  engagementScore: number
}

export async function GET(_request: NextRequest): Promise<Response> {
  const payload = await getPayloadClient()
  const recommendations = await payload.findGlobal({
    slug: "article-recommendations",
    depth: 2,
  })

  const candidates: RecommendedArticleCandidate[] = (recommendations?.rankings ?? [])
    // Rankings are rewritten every half hour; an article unpublished since stays out.
    .filter(
      (r): r is typeof r & { article: Article } =>
        typeof r.article === "object" && r.article?._status === "published",
    )
    .map((r) => {
      const article = r.article
      const metaImage = article.meta?.image
      return {
        slug: article.slug ?? "",
        title: article.title,
        metaImage:
          typeof metaImage === "object" && metaImage !== null
            ? (metaImage as Media & { mimeType: `image/${string}` })
            : null,
        metaDescription: article.meta?.description ?? null,
        publishedAt: article.publishedAt ?? null,
        engagementScore: r.engagementScore,
      }
    })

  return Response.json(
    { candidates },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  )
}

export const dynamic = "force-dynamic"
