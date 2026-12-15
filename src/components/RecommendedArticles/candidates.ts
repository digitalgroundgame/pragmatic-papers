import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"

let pending: Promise<RecommendedArticleCandidate[]> | null = null

/**
 * The ranked articles readers are sent to next, fetched once per page however many sections
 * show them (Recommended, Newsreel). A failed request isn't kept, so the next caller retries.
 */
export function loadRecommendedCandidates(): Promise<RecommendedArticleCandidate[]> {
  pending ??= fetch("/recommended-articles.json", {
    cache: "no-store",
    priority: "low",
  } as RequestInit)
    .then((r) => {
      if (!r.ok) throw new Error(`recommended-articles.json answered ${r.status}`)
      return r.json() as Promise<{ candidates: RecommendedArticleCandidate[] }>
    })
    .then(({ candidates }) => candidates)
    .catch((error: unknown) => {
      pending = null
      throw error
    })
  return pending
}

/** Forgets the fetched list, for tests and stories that serve a different one. */
export function resetRecommendedCandidates(): void {
  pending = null
}
