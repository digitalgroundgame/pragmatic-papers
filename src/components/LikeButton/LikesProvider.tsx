"use client"

import { sendGAEvent } from "@next/third-parties/google"
import React, { createContext, use, useEffect, useRef, useState } from "react"

import type { Likes } from "@/plugins/likes"
import { LIKES_PATH } from "@/plugins/likes/constants"

import { signInToLike } from "./signInPath"

interface ArticleLikes {
  likes: Likes
  slug: string
  /** Likes the article or takes the like back. Resolves false when that didn't save. */
  toggle: () => Promise<boolean>
}

const LikesContext = createContext<ArticleLikes | null>(null)

/** The article's likes, or null where likes are off. */
export const useLikes = (): ArticleLikes | null => use(LikesContext)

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

export interface LikesProviderProps {
  /** Whether the article takes likes. Off, its Like buttons render nothing. */
  enabled: boolean
  articleId: number
  slug: string
  /** Payload's API route. */
  apiPath?: string
  children: React.ReactNode
}

/**
 * Loads an article's likes once for all its Like buttons, and keeps them in step. The page is
 * one cached copy for everyone, so the browser asks for the count and the reader's own like.
 */
export const LikesProvider: React.FC<LikesProviderProps> = ({
  enabled,
  articleId,
  slug,
  apiPath = "/api",
  children,
}) => {
  const [likes, setLikes] = useState<Likes>(UNKNOWN)
  // Set by a tap, so the first load can't overwrite what the reader has done since.
  const touched = useRef(false)
  const saving = useRef(false)
  const url = `${apiPath}${LIKES_PATH}/${articleId}`

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    void request(url).then((loaded) => {
      if (!cancelled && !touched.current && typeof loaded !== "number") setLikes(loaded)
    })
    return () => {
      cancelled = true
    }
  }, [enabled, url])

  const toggle = async (): Promise<boolean> => {
    if (saving.current) return true
    saving.current = true
    touched.current = true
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
      return true
    }
    if (saved === 401) {
      // The session ended since the page loaded.
      setLikes({ ...before, liked: false, signedIn: false })
      window.location.assign(signInToLike(slug))
      return true
    }
    setLikes(before)
    return false
  }

  return <LikesContext value={enabled ? { likes, slug, toggle } : null}>{children}</LikesContext>
}
