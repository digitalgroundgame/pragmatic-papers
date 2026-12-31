import type { Metadata } from "next"

import { PayloadRedirects } from "@/components/PayloadRedirects"
import { queryPageBySlug } from "@/data/queries"
import { draftMode } from "next/headers"

import { hasPaginatedBlock } from "@/blocks/paginatedBlocks"
import { RenderBlocks } from "@/blocks/RenderBlocks"
import { JsonLd } from "@/components/JsonLd"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { RenderHero } from "@/heros/RenderHero"
import { generateMeta } from "@/utilities/generateMeta"
import { paginatedPath, parsePageParam } from "@/utilities/pagination"
import { notFound, permanentRedirect } from "next/navigation"
import { buildBreadcrumbJsonLd } from "@/utilities/structuredData"
import { Breadcrumbs, type Crumb } from "@/components/Breadcrumbs"
import { getSiteName } from "@/data/siteName"

// Rendered on a slug's first request and kept: saving the page revalidates it, and so does a
// save to anything its lists show. The hour is a backstop. `page/[page]/page.tsx` serves a
// list's later pages with this same component. The home page is `../page.tsx`, and `/home`
// redirects there (next.config.ts).
export const revalidate = 3600

export function generateStaticParams(): { slug: string }[] {
  return []
}

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug, page: pageParam } = await params
  const page = await queryPageBySlug(slug)

  const canonicalPath = hasPaginatedBlock(page?.layout)
    ? paginatedPath(`/${slug}`, parsePageParam(pageParam) ?? 1)
    : `/${slug}`
  return generateMeta({ doc: page, canonicalPath, siteName: await getSiteName() })
}

interface Args {
  params: Promise<{
    slug: string
    /** The `[page]` segment, on a later page of the page's list. */
    page?: string
  }>
}

export default async function Page({ params }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug, page: pageParam } = await params
  const pageNumber = parsePageParam(pageParam)
  if (!pageNumber) notFound()
  const url = `/${slug}`
  if (pageParam !== undefined && pageNumber === 1) permanentRedirect(url)
  const page = await queryPageBySlug(slug)

  if (!page) {
    return <PayloadRedirects url={url} />
  }
  // Only a page with a list has later pages.
  if (pageNumber > 1 && !hasPaginatedBlock(page.layout)) permanentRedirect(url)

  const { hero, layout } = page

  // Flat today. Once pages nest, this is nestedDocsTrail(page.breadcrumbs).
  const trail: Crumb[] = [{ name: page.title, path: `/${slug}` }]
  return (
    <>
      <Breadcrumbs items={trail} />
      <article>
        <JsonLd data={[buildBreadcrumbJsonLd(trail)]} />
        {/* Allows redirects for valid pages too */}
        <PayloadRedirects disableNotFound url={url} />

        {draft && <LivePreviewListener />}

        <RenderHero {...hero} title={page.title} />

        <RenderBlocks blocks={layout} pageNumber={pageNumber} basePath={url} />
      </article>
    </>
  )
}
