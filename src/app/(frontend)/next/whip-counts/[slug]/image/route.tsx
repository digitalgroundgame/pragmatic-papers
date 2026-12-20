import { ImageResponse } from "next/og"
import React from "react"

import { queryInteractiveBySlug } from "@/data/interactives"
import { profileKind } from "@/plugins/interactives/profiles"
import { CARD_SIZE } from "@/plugins/interactives/picture/CardFrame"
import { WhipCountCard } from "@/plugins/interactives/whip-count/card"
import { loadOgFonts } from "@/app/(frontend)/ogFonts"
import { loadWhipCount, whipCountUpdatedAt } from "@/data/interactives"
import { OG_IMAGE_CACHE_CONTROL } from "@/utilities/cacheControl"

interface Args {
  params: Promise<{ slug: string }>
}

/**
 * A whip count's link preview, 1200×630: the leading candidates head to head, one tick a voter,
 * the countdown and the site's mark (`WhipCountCard`). The page's metadata points at it, with
 * a query that changes with the count and the countdown's days, so the edge may keep each one a
 * day.
 */
export async function GET(_request: Request, { params }: Args): Promise<Response> {
  const { slug } = await params
  const interactive = await queryInteractiveBySlug(slug)
  if (!interactive || profileKind(interactive.profile) !== "whip-count") {
    return new Response("Not found", { status: 404 })
  }
  const count = await loadWhipCount(interactive)
  if (!count.success) return new Response("Not found", { status: 404 })

  return new ImageResponse(
    <WhipCountCard
      title={interactive.title}
      data={count.value}
      now={new Date()}
      updatedAt={await whipCountUpdatedAt(interactive)}
    />,
    {
      ...CARD_SIZE,
      fonts: await loadOgFonts(),
      headers: { "Cache-Control": OG_IMAGE_CACHE_CONTROL },
    },
  )
}
