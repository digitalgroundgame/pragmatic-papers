"use client"

import { Heart } from "lucide-react"
import React, { useState } from "react"

import { CountBadge } from "@/components/CountBadge"
import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/ui/link-button"
import { formatCount } from "@/utilities/formatCount"
import { cn } from "@/utilities/utils"

import { useLikes } from "./LikesProvider"
import { signInToLike } from "./signInPath"

export { LikesProvider } from "./LikesProvider"

export interface LikeButtonProps {
  /**
   * `icon` is the icon button in the article's actions bar; `button` (the default) is the
   * labelled button under the article.
   */
  variant?: "button" | "icon"
}

/**
 * Likes the article its `LikesProvider` names, or takes the like back; nothing where likes are
 * off. For someone signed out it's a link to Join, which brings them back to the article.
 */
export const LikeButton: React.FC<LikeButtonProps> = ({ variant = "button" }) => {
  const article = useLikes()
  const [failed, setFailed] = useState(false)
  if (!article) return null

  const { count, liked, signedIn } = article.likes
  const icon = variant === "icon"
  const look = {
    variant: icon ? "ghost" : "outline",
    size: icon ? "icon-lg" : "lg",
    className: "relative",
    "aria-label": icon ? (count === null ? "Like" : `Like ${formatCount(count)}`) : undefined,
  } as const
  const label = (
    <>
      <Heart aria-hidden="true" className={cn(liked && "fill-brand-fill text-brand-fill")} />
      {icon ? (
        count !== null && <CountBadge count={count} />
      ) : (
        <>
          Like{" "}
          {count !== null && (
            <span className="text-muted-foreground tabular-nums">
              {count.toLocaleString("en-US")}
            </span>
          )}
        </>
      )}
    </>
  )

  const toggle = async () => {
    setFailed(false)
    setFailed(!(await article.toggle()))
  }

  return (
    <div className="relative flex shrink-0 items-center">
      {signedIn ? (
        <Button {...look} aria-pressed={liked} onClick={() => void toggle()}>
          {label}
        </Button>
      ) : (
        <LinkButton {...look} href={signInToLike(article.slug)} rel="nofollow">
          {label}
        </LinkButton>
      )}
      <span
        role="status"
        className={cn(
          "text-destructive text-sm",
          icon
            ? "bg-background absolute top-full right-0 z-10 whitespace-nowrap"
            : "not-empty:ml-2",
        )}
      >
        {failed ? "That didn't save. Try again." : null}
      </span>
    </div>
  )
}
