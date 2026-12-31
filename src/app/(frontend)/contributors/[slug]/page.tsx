import { AuthorArticleCard } from "@/components/Articles/AuthorArticleCard"
import { mediaVariant } from "@/utilities/mediaVariant"
import { AuthorLinks } from "@/components/Authors/AuthorLinks"
import { JsonLd } from "@/components/JsonLd"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { Media } from "@/components/Media"
import { PageRange } from "@/components/PageRange"
import { Pagination } from "@/components/Pagination"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import RichText from "@/components/RichText"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Separator } from "@/components/ui/separator"
import type { Article as ArticleType, Volume } from "@/payload-types"
import { getInitials } from "@/utilities/getInitials"
import { isResolved } from "@/utilities/relationships"
import { getMediaUrl } from "@/utilities/getMediaUrl"
import { getPayloadClient } from "@/data/payload"
import { paginatedPath, parsePageParam } from "@/utilities/pagination"
import { getSiteURL } from "@/utilities/getURL"
import { mergeOpenGraph } from "@/utilities/mergeOpenGraph"
import { queryUserBySlug, queryVolumesForArticles } from "@/data/queries"
import { buildBreadcrumbJsonLd, buildPersonJsonLd } from "@/utilities/structuredData"
import type { Metadata } from "next"
import { draftMode } from "next/headers"
import { notFound, permanentRedirect } from "next/navigation"
import React, { cache } from "react"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { relationshipId } from "@/utilities/relationships"
import { ARTICLES_PER_PAGE, queryArticlesByAuthor } from "./queryArticlesByAuthor"
import { getSiteName } from "@/data/siteName"
import { pageTitle } from "@/utilities/siteName"

// Rendered on a contributor's first request and kept: saving the contributor, or an article,
// revalidates it. The hour is a backstop. `page/[page]/page.tsx` serves later pages with this
// component.
export const revalidate = 3600

export function generateStaticParams(): { slug: string }[] {
  return []
}

interface Args {
  params: Promise<{
    slug: string
    /** The `[page]` segment, on a later page of the contributor's articles. */
    page?: string
  }>
}

// Contributor pages were first served at /authors/<user id>, and search engines still request those
// URLs (next.config.ts redirects them here). A number that isn't anyone's slug is looked up as an id and sent to that author's page.
const queryUserSlugById = cache(async (slug: string): Promise<string | null> => {
  if (!/^\d+$/.test(slug)) return null
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "users",
    limit: 1,
    overrideAccess: false,
    pagination: false,
    select: { slug: true },
    where: { id: { equals: Number(slug) } },
  })
  return docs[0]?.slug || null
})

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug, page } = await params
  const user = await queryUserBySlug(slug)

  const name = user?.name || "Contributor"
  const siteName = await getSiteName()
  const title = pageTitle(name, siteName)

  const affiliationPart = user?.affiliation ? `, ${user.affiliation}` : ""
  const description = `Articles and contributions by ${name}${affiliationPart}. Read their work on ${siteName}.`

  const profileImage = user?.profileImage
  const ogImage =
    profileImage && typeof profileImage !== "number"
      ? getMediaUrl(mediaVariant(profileImage, "og")?.url || profileImage.url)
      : undefined

  const serverUrl = getSiteURL()
  const canonicalUrl = `${serverUrl}${paginatedPath(`/contributors/${slug}`, parsePageParam(page) ?? 1)}`

  return {
    title,
    description,
    openGraph: mergeOpenGraph(siteName, {
      title,
      description,
      url: canonicalUrl,
      type: "profile",
      images: ogImage ? [{ url: ogImage }] : undefined,
    }),
    twitter: {
      card: "summary",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
    alternates: {
      canonical: canonicalUrl,
    },
  }
}

export default async function AuthorPage({ params }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "", page: pageParam } = await params
  const page = parsePageParam(pageParam)
  if (!page) notFound()

  const user = await queryUserBySlug(slug)
  const url = `/contributors/${slug}`
  if (pageParam !== undefined && page === 1) permanentRedirect(url)
  if (!user) {
    const currentSlug = await queryUserSlugById(slug)
    if (currentSlug) permanentRedirect(`/contributors/${currentSlug}`)
    return <PayloadRedirects url={url} />
  }

  const {
    docs: articles,
    totalDocs,
    totalPages,
    page: currentPage,
  } = await queryArticlesByAuthor(user.id, page)
  // A page past the last one would be an empty listing that names itself as canonical.
  if (page > 1 && page > totalPages) notFound()
  const articleIds = articles.map((article) => article.id).filter(Boolean)
  const volumes = await queryVolumesForArticles(articleIds)

  const volumeByArticleId = new Map<number, Volume>()

  for (const volume of volumes) {
    const volumeArticles = volume.articles || []
    for (const articleRef of volumeArticles) {
      const articleId = relationshipId(articleRef)
      if (articleId != null && !volumeByArticleId.has(articleId)) {
        volumeByArticleId.set(articleId, volume)
      }
    }
  }

  const hasBiography = !!user.biography

  const profile = user.profileImage
  const profileImageUrl = isResolved(profile)
    ? (mediaVariant(profile, "square")?.url ?? undefined)
    : undefined
  const initials = getInitials(user.name || "Contributor")
  const trail = [
    { name: "Contributors", path: "/contributors" },
    { name: user.name || "Contributor", path: url },
  ]

  return (
    <>
      <Breadcrumbs items={trail} />
      <article className="mx-auto max-w-3xl space-y-6 px-4">
        <JsonLd data={[buildPersonJsonLd(user, url), buildBreadcrumbJsonLd(trail)]} />
        {/* Allows redirects for valid pages too */}
        <PayloadRedirects disableNotFound url={url} />

        {draft && <LivePreviewListener />}

        <header className="flex flex-col items-center space-y-3 text-center">
          {profile && (
            <Avatar size="2xl" className="aspect-square border">
              <AvatarImage
                src={profileImageUrl}
                render={<Media media={profile} sizes="128px" preload />}
              />
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          )}
          <h1>{user.name || "Contributor"}</h1>
          {user.affiliation && <p className="text-muted-foreground text-sm">{user.affiliation}</p>}
          <AuthorLinks socials={user.socials} />
        </header>

        {hasBiography && (
          <section className="mb-10" aria-label="Author biography">
            <h2 className="mb-3">Bio</h2>
            <RichText enableGutter={false} data={user.biography as ArticleType["content"]} />
          </section>
        )}

        <Separator className="my-16" />

        <section aria-label="Articles by this author">
          <div className="mb-4 flex items-center justify-between">
            <h2>Articles</h2>
            <PageRange
              collection="articles"
              currentPage={currentPage}
              limit={ARTICLES_PER_PAGE}
              totalDocs={totalDocs}
            />
          </div>
          {totalDocs === 0 ? (
            <p className="text-muted-foreground text-sm">{`Look out for this author's debut!`}</p>
          ) : (
            <>
              <div className="mt-4 flex flex-col gap-4">
                {articles.map((article) => {
                  const volume = volumeByArticleId.get(article.id)
                  return <AuthorArticleCard key={article.id} article={article} volume={volume} />
                })}
              </div>
              <Pagination basePath={url} page={currentPage} totalPages={totalPages} />
            </>
          )}
        </section>
      </article>
    </>
  )
}
