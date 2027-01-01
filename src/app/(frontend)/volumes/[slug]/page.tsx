import { ArticleCard } from "@/components/ArticleCard"
import { AuthorList } from "@/components/Authors/AuthorList"
import { Byline } from "@/components/Authors/Byline"
import { toBylineAuthor } from "@/components/Authors/BylineAuthor"
import { JsonLd } from "@/components/JsonLd"
import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { PageEnter } from "@/components/PageTransition"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import RichText from "@/components/RichText"
import { ShareButtons } from "@/components/ShareButtons"
import { Separator } from "@/components/ui/separator"
import type { Article, User } from "@/payload-types"
import { formatLongDate } from "@/utilities/formatDate"
import { generateMeta } from "@/utilities/generateMeta"
import { getSiteURL } from "@/utilities/getURL"
import { queryVolumeBySlug } from "@/data/queries"
import { isResolved } from "@/utilities/relationships"
import { buildBreadcrumbJsonLd, buildVolumeJsonLd } from "@/utilities/structuredData"
import { withCoverAsShareImage } from "@/collections/Volumes/shareImage"
import { volumeMetaTitle, volumeTitles } from "@/collections/Volumes/volumeTitle"
import type { Metadata } from "next"
import { draftMode } from "next/headers"
import React from "react"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { PageShell, ReadingColumn } from "@/components/PageShell"
import { getPayloadClient } from "@/data/payload"
import { PRERENDER_LIMIT } from "@/utilities/prerender"

import { VolumeHeader } from "./VolumeHeader"
import { VolumeLead } from "./VolumeLead"
import { getSiteName } from "@/data/siteName"

// Prerendered from generateStaticParams; a slug published since the build is rendered on its
// first request and cached the same way. Saving the volume, one of its articles, an author or the
// volume's creator revalidates it. The hour is a backstop for what changes without any of those.
export const revalidate = 3600

export async function generateStaticParams(): Promise<{ slug: string | null | undefined }[]> {
  const payload = await getPayloadClient()
  const volumes = await payload.find({
    collection: "volumes",
    draft: false,
    limit: PRERENDER_LIMIT,
    overrideAccess: false,
    pagination: false,
    sort: "-publishedAt",
    select: {
      slug: true,
    },
  })

  return volumes.docs.map(({ slug }) => ({ slug }))
}

interface Args {
  params: Promise<{
    slug?: string
  }>
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = "" } = await paramsPromise
  const volume = await queryVolumeBySlug(slug)

  const siteName = await getSiteName()
  const meta = await generateMeta({
    doc: volume && withCoverAsShareImage(volume),
    canonicalPath: `/volumes/${slug}`,
    siteName,
  })
  if (!volume) return meta

  const title = volumeMetaTitle(volume, siteName)
  return {
    ...meta,
    title,
    openGraph: { ...meta.openGraph, title },
    twitter: { ...meta.twitter, title },
  }
}

export default async function VolumePage({
  params: paramsPromise,
}: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "" } = await paramsPromise
  const url = "/volumes/" + slug
  const volume = await queryVolumeBySlug(slug)

  if (!volume) return <PayloadRedirects url={url} />

  const { label, full } = volumeTitles(volume)
  const trail = [
    { name: "Volumes", path: "/volumes" },
    { name: label, path: url },
  ]

  const { cover, createdBy, publishedAt, editorsNote } = volume

  const articles = volume.articles?.filter(isResolved<Article>)

  if (!articles) return <PayloadRedirects url={url} />

  const seen = new Set<number>()
  const volumeAuthors = articles
    ?.flatMap((article) => (article.authors || []).filter(isResolved<User>) ?? [])
    .filter((a) => {
      if (seen.has(a.id)) return false
      seen.add(a.id)
      return true
    })

  return (
    <PageEnter>
      <Breadcrumbs shell items={trail} />
      <PageShell>
        <JsonLd data={[buildVolumeJsonLd(volume, url), buildBreadcrumbJsonLd(trail)]} />
        {/* Allows redirects for valid pages too */}
        <PayloadRedirects disableNotFound url={url} />

        {draft && <LivePreviewListener />}
        <VolumeLead cover={cover}>
          <VolumeHeader volume={volume} />
          {isResolved<User>(createdBy) && <Byline authors={[toBylineAuthor(createdBy)]} />}
          <div className="flex items-center gap-2">
            {publishedAt && (
              <PrefetchLink
                href={`/volumes/${volume.slug}`}
                className="text-brand-text font-serif font-semibold underline-offset-4 hover:underline"
              >
                <time dateTime={publishedAt}>{formatLongDate(publishedAt)}</time>
              </PrefetchLink>
            )}
            <ShareButtons url={`${getSiteURL()}${url}`} title={full} className="ml-auto" />
          </div>
        </VolumeLead>
        <ReadingColumn className="mx-auto">
          <RichText className="drop-cap" enableGutter={false} data={editorsNote} />
        </ReadingColumn>
        <Separator />
        <section className="space-y-4">
          <h2>Articles in this Volume</h2>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {/* Without a cover, the first row is in view on load, and its image is usually the
                page's largest paint. */}
            {articles?.map((article, index) => (
              <ArticleCard
                key={article.id}
                doc={article}
                preload={!cover && index < 3}
                relationTo="articles"
              />
            ))}
          </div>
        </section>
        <AuthorList aria-label="Volume Authors" authors={volumeAuthors} />
      </PageShell>
    </PageEnter>
  )
}
