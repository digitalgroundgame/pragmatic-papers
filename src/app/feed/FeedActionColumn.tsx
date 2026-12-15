"use client"

import { Media } from "@/components/Media"
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { ShareIcon } from "@/components/ShareIcon"
import type { User } from "@/payload-types"
import { getClientURL } from "@/utilities/getURL"
import { isResolved } from "@/utilities/relationships"
import { cn } from "@/utilities/utils"
import Link from "next/link"
import React from "react"
import type { FeedArticleSummary } from "./types"

interface FeedActionColumnProps {
  article: FeedArticleSummary
}

type ResolvedAuthor = User

const MAX_VISIBLE_AVATARS = 3

/** One circle of the author cluster: 38px, ringed in the dark of the hero's scrim. */
const AVATAR_CIRCLE = "size-9.5 rounded-full ring-2 ring-black/60"

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ""
  if (parts.length === 1) return parts[0]?.slice(0, 2).toUpperCase() || ""
  return ((parts[0]?.charAt(0) || "") + (parts[1]?.charAt(0) || "")).toUpperCase()
}

function getProfileImageUrl(author: ResolvedAuthor): string | undefined {
  const img = author.profileImage
  if (!img || typeof img === "number") return undefined
  return img.sizes?.square?.url ?? img.url ?? undefined
}

// The right-aligned column of per-article actions that sits above the
// hero title card. Author avatars on top, action buttons below; this is
// where future narration / comments controls will live too.
export function FeedActionColumn({ article }: FeedActionColumnProps): React.ReactNode {
  const handleShare = () => {
    const url = `${getClientURL()}/articles/${article.slug}`
    const title = article.title
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      navigator.share({ title, url }).catch(() => {
        /* user cancelled or share unavailable */
      })
      return
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(url).catch(() => {
        /* clipboard blocked */
      })
    }
  }

  const authors: ResolvedAuthor[] = (article.authors ?? [])
    .filter(isResolved<User>)
    .filter((a) => Boolean(a.slug))
  const visibleAuthors = authors.slice(0, MAX_VISIBLE_AVATARS)
  const overflow = authors.length - visibleAuthors.length

  return (
    // Centered, so the avatars and the share button share one axis.
    <div className="flex flex-col items-center gap-3">
      {visibleAuthors.length > 0 && (
        // A vertical cluster: each circle tucks under the one above it, and a dark ring
        // cuts it from its neighbour and from the photo behind.
        <AvatarGroup className="flex-col items-center -space-y-2.5 space-x-0">
          {visibleAuthors.map((author, idx) => {
            const profileImage = author.profileImage
            const profileImageUrl = getProfileImageUrl(author)
            const name = author.name || "Author"
            return (
              <Link
                key={author.id}
                href={`/contributors/${author.slug}`}
                className="relative block rounded-full"
                style={{ zIndex: MAX_VISIBLE_AVATARS + 1 - idx }}
              >
                {/* The name is text, not an aria-label: the initials the fallback
                    shows would be visible text missing from the label. */}
                <span className="sr-only">{name}</span>
                <Avatar
                  aria-hidden
                  size="default"
                  className={cn(
                    AVATAR_CIRCLE,
                    "transition-[filter] duration-300 ease-out hover:brightness-[1.02] hover:contrast-[1.16] hover:saturate-[1.16]",
                  )}
                >
                  <AvatarImage
                    src={profileImageUrl}
                    render={
                      profileImage && typeof profileImage !== "number" ? (
                        <Media media={profileImage} sizes="38px" variant="square" />
                      ) : undefined
                    }
                  />
                  <AvatarFallback className="bg-muted text-foreground font-sans text-xs">
                    {getInitials(name)}
                  </AvatarFallback>
                </Avatar>
              </Link>
            )
          })}
          {overflow > 0 && (
            <AvatarGroupCount
              className={cn(AVATAR_CIRCLE, "bg-muted text-foreground z-0 font-sans text-xs")}
            >
              <span aria-hidden>{`+${overflow}`}</span>
              <span className="sr-only">{`${overflow} more ${overflow === 1 ? "author" : "authors"}`}</span>
            </AvatarGroupCount>
          )}
        </AvatarGroup>
      )}

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={handleShare}
        className="size-10.5 rounded-full border-2 border-white/15 bg-white/10 text-white backdrop-blur-md hover:bg-white/20 hover:text-white"
        aria-label="Share article"
      >
        <ShareIcon className="size-5" />
      </Button>
    </div>
  )
}
