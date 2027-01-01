import { Tile, TileList } from "@/components/Tile"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { Pagination } from "@/components/Pagination"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import type { Topic, User } from "@/payload-types"
import { generateMeta } from "@/utilities/generateMeta"
import { paginatedPath, parsePageParam } from "@/utilities/pagination"
import { querySitePage, queryTopicBySlug } from "@/data/queries"
import type { Metadata } from "next"
import { draftMode } from "next/headers"
import { notFound, permanentRedirect } from "next/navigation"
import React, { cache } from "react"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { PageHeader, PageShell } from "@/components/PageShell"
import { WithPanels } from "@/blocks/Panel/Component"
import { DEFAULT_ASIDES, inheritedAside } from "@/blocks/Panel/aside"
import { TOPICS_TITLE } from "@/collections/Pages/starterPages/topics"
import { isResolved } from "@/utilities/relationships"
import { Byline } from "@/components/Authors/Byline"
import { toBylineAuthor } from "@/components/Authors/BylineAuthor"
import { getPayloadClient } from "@/data/payload"
import { getSiteName } from "@/data/siteName"

interface Args {
  params: Promise<{
    slug: string
    /** The `[page]` segment, on a later page of the topic's articles. */
    page?: string
  }>
}

// Rendered on a topic's first request and kept: saving the topic, or an article, revalidates
// it. The hour is a backstop. `page/[page]/page.tsx` serves later pages with this component.
export const revalidate = 3600

export function generateStaticParams(): { slug: string }[] {
  return []
}

const ARTICLES_PER_PAGE = 5
const queryArticlesByTopic = cache(async (topicId: number, page: number = 1) => {
  const { isEnabled: draft } = await draftMode()

  const payload = await getPayloadClient()

  return await payload.find({
    collection: "articles",
    draft,
    limit: ARTICLES_PER_PAGE,
    page,
    overrideAccess: draft,
    where: {
      topics: {
        equals: topicId,
      },
    },
    depth: 2,
  })
})

export async function generateMetadata({ params }: Args): Promise<Metadata> {
  const { slug = "", page } = await params
  const topic = await queryTopicBySlug(slug)

  return generateMeta({
    doc: topic,
    canonicalPath: paginatedPath(`/topics/${slug}`, parsePageParam(page) ?? 1),
    siteName: await getSiteName(),
  })
}

export default async function TopicPage({ params }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "", page: pageParam } = await params
  const page = parsePageParam(pageParam)
  if (!page) notFound()

  const url = `/topics/${slug}`
  if (pageParam !== undefined && page === 1) permanentRedirect(url)
  const topic = await queryTopicBySlug(slug)

  if (!topic) return <PayloadRedirects url={url} />

  const {
    docs: articles,
    totalDocs,
    totalPages,
    page: currentPage,
  } = await queryArticlesByTopic(topic.id, page)
  // A page past the last one would be an empty listing that names itself as canonical.
  if (page > 1 && page > totalPages) notFound()
  const topicsPage = await querySitePage("topics")
  const aside = inheritedAside(
    topic.customAside ? (topic.aside ?? []) : null,
    topicsPage?.template,
    DEFAULT_ASIDES.topic,
  )
  return (
    <>
      <Breadcrumbs
        shell
        items={[
          { name: topicsPage?.title ?? TOPICS_TITLE, path: "/topics" },
          { name: topic.name, path: url },
        ]}
      />
      <PageShell>
        <PayloadRedirects disableNotFound url={url} />

        {draft && <LivePreviewListener />}

        <PageHeader title={topic.name} description={topic.description} />

        <WithPanels panels={aside} context={{ topicId: topic.id }}>
          <section aria-label="Articles for this topic">
            <h2 className="sr-only">Articles</h2>
            {totalDocs === 0 ? (
              <p className="text-muted-foreground text-sm">No articles found for this topic yet.</p>
            ) : (
              <>
                <TileList>
                  {articles.map((article) => {
                    return (
                      <Tile
                        key={article.id}
                        href={`/articles/${article.slug}`}
                        title={article.title}
                        summary={article.meta?.description}
                        image={article.meta?.image}
                        // The article's other topics; this one is the page.
                        badges={(article.topics ?? [])
                          .filter(isResolved<Topic>)
                          .filter((t) => t.id !== topic.id && t.slug)
                          .map((t) => ({ label: t.name, href: `/topics/${t.slug}` }))}
                        byline={
                          <Byline
                            size="sm"
                            authors={(article.authors ?? [])
                              .filter(isResolved<User>)
                              .map(toBylineAuthor)}
                          />
                        }
                      />
                    )
                  })}
                </TileList>
                <Pagination basePath={url} page={currentPage} totalPages={totalPages} />
              </>
            )}
          </section>
        </WithPanels>
      </PageShell>
    </>
  )
}
