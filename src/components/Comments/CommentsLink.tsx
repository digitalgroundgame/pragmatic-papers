"use client"

import { MessageCircle } from "lucide-react"
import React, { useEffect, useState } from "react"

import { CountBadge } from "@/components/CountBadge"
import { buttonVariants } from "@/components/ui/button"
import { formatCount } from "@/utilities/formatCount"
import { cn } from "@/utilities/utils"

/** How many comments an article has, or 0 when that can't be read. */
async function countComments(url: string): Promise<number> {
  try {
    const response = await fetch(url)
    if (!response.ok) return 0
    return ((await response.json()) as { count: number }).count
  } catch {
    return 0
  }
}

export interface CommentsLinkProps {
  articleId: number
  /** Payload's API route. */
  apiPath?: string
  className?: string
}

/**
 * Jumps to the Comments heading below an article (the `#comments` section that
 * `Comments` and `CommentsUnpublished` render), with how many there are over its icon. A plain
 * anchor, so the page's smooth scrolling and the section's scroll margin apply, and scrolling
 * there brings the thread close enough to load.
 */
export function CommentsLink({
  articleId,
  apiPath = "/api",
  className,
}: CommentsLinkProps): React.ReactElement {
  const [count, setCount] = useState(0)
  const url = `${apiPath}/comments/count/${articleId}`

  useEffect(() => {
    let cancelled = false
    void countComments(url).then((counted) => {
      if (!cancelled) setCount(counted)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  return (
    <a
      href="#comments"
      aria-label={count > 0 ? `Comments ${formatCount(count)}` : "Comments"}
      data-slot="button"
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-lg" }),
        "relative shrink-0",
        className,
      )}
    >
      <MessageCircle aria-hidden="true" />
      {count > 0 && <CountBadge count={count} />}
    </a>
  )
}
