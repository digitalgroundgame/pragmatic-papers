import type { Metadata } from "next"
import { draftMode } from "next/headers"
import React from "react"

import { WithPanels } from "@/blocks/Panel/Component"
import { RenderBlocks } from "@/blocks/RenderBlocks"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { PageShell } from "@/components/PageShell"
import { SitePageHeader } from "@/components/PageShell/SitePageHeader"
import {
  TOPICS_ASIDE,
  TOPICS_DESCRIPTION,
  TOPICS_TITLE,
  topicsPage,
} from "@/collections/Pages/starterPages/topics"
import { querySitePage } from "@/data/queries"
import { generateMeta } from "@/utilities/generateMeta"
import { paginatedPath, parsePageParam } from "@/utilities/pagination"
import { notFound, permanentRedirect } from "next/navigation"
import { getSiteName } from "@/data/siteName"

interface Args {
  /** `page` is the `[page]` segment, on a later page of the list (`page/[page]/page.tsx`). */
  params: Promise<{ page?: string }>
}

// Prerendered; saving a topic, or the Topics page, revalidates it. The hour is a backstop.
export const revalidate = 3600

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { page: pageParam } = await params
  const page = await querySitePage("topics")
  return generateMeta({
    doc: page ?? topicsPage,
    canonicalPath: paginatedPath("/topics", parsePageParam(pageParam) ?? 1),
    siteName: await getSiteName(),
  })
}

/**
 * Every topic. The list is the site's (the Topics list block); the title, introduction and
 * aside are the Topics site page's, which editors own. Until that page is published, the
 * route shows what it did as code, so a deploy that creates the draft changes nothing.
 */
export default async function TopicsPage({ params }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { page: pageParam } = await params
  const pageNumber = parsePageParam(pageParam)
  if (!pageNumber) notFound()
  if (pageParam !== undefined && pageNumber === 1) permanentRedirect("/topics")

  const page = await querySitePage("topics")
  const layout = page?.layout?.length ? page.layout : topicsPage.layout
  const aside = page ? page.aside : TOPICS_ASIDE

  return (
    <>
      <Breadcrumbs shell items={[{ name: page?.title ?? TOPICS_TITLE, path: "/topics" }]} />
      <PageShell as="div">
        {draft && <LivePreviewListener />}

        <SitePageHeader
          hero={page?.hero}
          title={page?.title ?? TOPICS_TITLE}
          description={TOPICS_DESCRIPTION}
        />

        <WithPanels panels={aside}>
          <RenderBlocks blocks={layout} pageNumber={pageNumber} basePath="/topics" />
        </WithPanels>
      </PageShell>
    </>
  )
}
