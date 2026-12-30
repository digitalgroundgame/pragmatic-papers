"use client"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"
import { BetaBadge } from "@/components/BetaBadge"
import { loadRecommendedCandidates } from "@/components/RecommendedArticles/candidates"
import { Skeleton } from "@/components/ui/skeleton"
import { useInView } from "@/hooks/useInView"
import { cn } from "@/utilities/utils"
import { sendGAEvent } from "@next/third-parties/google"
import React, { useEffect, useState } from "react"
import { FRAME, type NewsreelOrientation } from "./frame"
import { pickNewsreel } from "./pickNewsreel"
import { Reel } from "./Reel.lazy"

interface NewsreelProps {
  currentArticleSlug: string
  /** Vertical, like a phone's stories, for a column; horizontal for a wide one. */
  orientation?: NewsreelOrientation
}

/**
 * A reel of other articles under the one being read: one at a time, full picture, each linking
 * to its article. It plays through once while at least half of it is on screen, then rests on
 * the first; pointing at it, focusing inside it or the pause button holds it, and it never moves
 * for readers who ask for reduced motion.
 */
export function Newsreel({
  currentArticleSlug,
  orientation = "vertical",
}: NewsreelProps): React.ReactNode {
  const { ref: sectionRef, inView: nearby } = useInView<HTMLElement>({ rootMargin: "300px" })
  const [slides, setSlides] = useState<RecommendedArticleCandidate[] | null>(null)

  useEffect(() => {
    if (!nearby) return
    let cancelled = false
    loadRecommendedCandidates(currentArticleSlug)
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
    <section
      ref={sectionRef}
      aria-labelledby="newsreel-heading"
      // Vertical sits among the aside's panels, so it takes their heading.
      className={orientation === "vertical" ? "space-y-3" : undefined}
    >
      <h2
        id="newsreel-heading"
        className={orientation === "vertical" ? "mt-0! text-2xl md:text-3xl" : "mb-4"}
      >
        Newsreel
        <BetaBadge feature="newsreel" />
      </h2>
      <div className={cn("bg-muted relative overflow-hidden rounded-sm", FRAME[orientation])}>
        {slides === null ? (
          <Skeleton className="absolute inset-0 rounded-none" aria-hidden />
        ) : (
          <Reel slides={slides} currentArticleSlug={currentArticleSlug} orientation={orientation} />
        )}
      </div>
    </section>
  )
}
