import { ImageResponse } from "next/og"
import React from "react"

import { DrilldownCard } from "@/plugins/interactives/DrilldownCard"
import { loadInteractiveOverview, queryInteractiveBySlug } from "@/data/interactives"
import { CARD_SIZE } from "@/plugins/interactives/picture/CardFrame"
import { loadOgFonts } from "@/app/(frontend)/ogFonts"
import { OG_IMAGE_CACHE_CONTROL } from "@/utilities/cacheControl"

interface Args {
  params: Promise<{ slug: string }>
}

/**
 * A drilldown interactive's link preview, 1200×630: the overview map shaded in the profile's
 * seat colours (`DrilldownCard`). The page's metadata points at it with a query that changes
 * with the data's date, so the edge may keep each one a day.
 */
export async function GET(_request: Request, { params }: Args): Promise<Response> {
  const { slug } = await params
  const interactive = await queryInteractiveBySlug(slug)
  const composed = interactive ? await loadInteractiveOverview(interactive) : null
  if (!interactive || !composed) return new Response("Not found", { status: 404 })

  return new ImageResponse(
    <DrilldownCard
      title={interactive.title}
      overview={composed.overview}
      generatedAt={composed.generatedAt}
      sourceName={composed.source.name}
    />,
    {
      ...CARD_SIZE,
      fonts: await loadOgFonts(),
      headers: { "Cache-Control": OG_IMAGE_CACHE_CONTROL },
    },
  )
}
