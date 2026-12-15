"use client"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"
import { BetaBadge } from "@/components/BetaBadge"
import { loadRecommendedCandidates } from "@/components/RecommendedArticles/candidates"
import { Skeleton } from "@/components/ui/skeleton"
import { useInView } from "@/hooks/useInView"
import { sendGAEvent } from "@next/third-parties/google"
import React, { useEffect, useState } from "react"
import { pickNewsreel } from "./pickNewsreel"
import { Reel } from "./Reel.lazy"

interface NewsreelProps {
  currentArticleSlug: string
}

/**
 * A reel of other articles under the one being read: one at a time, full picture, each linking
 * to its article. It plays through once while at least half of it is on screen, then rests on
 * the first; pointing at it, focusing inside it or the pause button holds it, and it never moves
 * for readers who ask for reduced motion.
 */
export function Newsreel({ currentArticleSlug }: NewsreelProps): React.ReactNode {
  const { ref: sectionRef, inView: nearby } = useInView<HTMLElement>({ rootMargin: "300px" })
  const [slides, setSlides] = useState<RecommendedArticleCandidate[] | null>(null)

  useEffect(() => {
    if (!nearby) return
    let cancelled = false
    loadRecommendedCandidates()
      .then((candidates) => {
        if (cancelled) return
        const picks = pickNewsreel(candidates, currentArticleSlug)
        setSlides(picks)
        if (picks.length > 0) {
          sendGAEvent("event", "newsreel_view", {
            source_slug: currentArticleSlug,
            count: picks.length,
          })
        }
      })
      .catch(() => {
        if (!cancelled) setSlides([])
      })
    return () => {
      cancelled = true
    }
  }, [nearby, currentArticleSlug])

  if (slides && slides.length === 0) return null

  return (
    <section ref={sectionRef} aria-labelledby="newsreel-heading" className="mb-12">
      <h2 id="newsreel-heading" className="mb-4">
        Newsreel
        <BetaBadge feature="newsreel" />
      </h2>
      {slides === null ? (
        <Skeleton className="aspect-[4/5] w-full rounded-sm sm:aspect-video" aria-hidden />
      ) : (
        <Reel slides={slides} currentArticleSlug={currentArticleSlug} />
      )}
    </section>
  )
}
