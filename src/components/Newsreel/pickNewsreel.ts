import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

export const NEWSREEL_COUNT = 5

/**
 * The articles Newsreel promotes under an article: the most engaging ones other than the
 * article being read, those with a share image first, since a reel is mostly picture.
 */
export function pickNewsreel(
  candidates: RecommendedArticleCandidate[],
  currentSlug: string,
  count = NEWSREEL_COUNT,
): RecommendedArticleCandidate[] {
  return candidates
    .filter((c) => c.slug && c.slug !== currentSlug)
    .map((c, i) => ({ c, i }))
    .sort(
      (a, b) =>
        Number(Boolean(b.c.metaImage)) - Number(Boolean(a.c.metaImage)) ||
        b.c.engagementScore - a.c.engagementScore ||
        a.i - b.i,
    )
    .slice(0, count)
    .map(({ c }) => c)
}
