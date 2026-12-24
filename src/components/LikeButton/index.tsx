"use client"

import { sendGAEvent } from "@next/third-parties/google"
import { Heart } from "lucide-react"
import React, { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/ui/link-button"
import { useInView } from "@/hooks/useInView"
import type { Likes } from "@/plugins/likes"
import { LIKES_PATH } from "@/plugins/likes/constants"
import { cn } from "@/utilities/utils"

import { LIKE_ANCHOR, signInToLike } from "./signInPath"

export interface LikeButtonProps {
  articleId: number
  slug: string
  /** Payload's API route. */
  apiPath?: string
}

const UNKNOWN: Likes = { count: null, liked: false, signedIn: true }

/** Resolves the article's likes, or the status that turned the request away (0 offline). */
async function request(url: string, init?: RequestInit): Promise<Likes | number> {
  try {
    const response = await fetch(url, { credentials: "same-origin", ...init })
    return response.ok ? ((await response.json()) as Likes) : response.status
  } catch {
    return 0
  }
}

const Label: React.FC<{ likes: Likes }> = ({ likes: { count, liked } }) => (
  <>
    <Heart aria-hidden="true" className={cn(liked && "fill-brand-fill text-brand-fill")} />
    Like
    {count === null ? null : (
      <>
        {" "}
        <span className="text-muted-foreground tabular-nums">{count.toLocaleString("en-US")}</span>
      </>
    )}
  </>
)

/**
 * Likes an article, or takes the like back. The page is one cached copy for everyone, so the
 * count and the reader's own like load once they scroll near. For someone signed out it's a
 * link to Join, which brings them back here.
 */
export const LikeButton: React.FC<LikeButtonProps> = ({ articleId, slug, apiPath = "/api" }) => {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "400px" })
  const [likes, setLikes] = useState<Likes>(UNKNOWN)
  const [failed, setFailed] = useState(false)
  // Set by a tap, so the first load can't overwrite what the reader has done since.
  const touched = useRef(false)
  const saving = useRef(false)
  const url = `${apiPath}${LIKES_PATH}/${articleId}`

  useEffect(() => {
    if (!inView) return
    let cancelled = false
    void request(url).then((loaded) => {
      if (!cancelled && !touched.current && typeof loaded !== "number") setLikes(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [inView, url])

  const toggle = async () => {
    if (saving.current) return
    saving.current = true
    touched.current = true
    setFailed(false)
    const before = likes
    const liked = !before.liked
    setLikes({
      ...before,
      liked,
      count: before.count === null ? null : before.count + (liked ? 1 : -1),
    })
    const saved = await request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ liked }),
    })
    saving.current = false
    if (typeof saved !== "number") {
      setLikes(saved)
      if (liked) sendGAEvent("event", "like", { content_type: "article", item_id: slug })
    } else if (saved === 401) {
      // The session ended since the page loaded.
      setLikes({ ...before, liked: false, signedIn: false })
      window.location.assign(signInToLike(slug))
    } else {
      setLikes(before)
      setFailed(true)
    }
  }

  return (
    <div ref={ref} id={LIKE_ANCHOR} className="flex scroll-mt-24 items-center">
      {likes.signedIn ? (
        <Button
          variant="outline"
          size="lg"
          aria-pressed={likes.liked}
          onClick={() => void toggle()}
        >
          <Label likes={likes} />
        </Button>
      ) : (
        <LinkButton variant="outline" size="lg" href={signInToLike(slug)} rel="nofollow">
          <Label likes={likes} />
        </LinkButton>
      )}
      <span role="status" className="text-destructive text-sm not-empty:ml-2">
        {failed ? "That didn't save. Try again." : null}
      </span>
    </div>
  )
}
