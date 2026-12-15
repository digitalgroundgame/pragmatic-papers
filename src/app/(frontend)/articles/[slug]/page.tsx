import type { Metadata } from "next"
import type { User } from "@/payload-types"
import { draftMode } from "next/headers"
import React from "react"

import { EndRule } from "@/blocks/SquiggleRule/EndRule"
import { ArticleFooter } from "@/components/ArticleFooter"
import { ArticleFooterActions } from "@/components/ArticleFooter/ArticleFooterActions"
import { ArticleSidebar } from "@/components/ArticleSidebar"
import { AuthorList } from "@/components/Authors/AuthorList"
import { Newsreel } from "@/components/Newsreel"
import { Comments } from "@/components/Comments"
import { CommentsUnpublished } from "@/components/Comments/Unpublished"
import { FootnoteList } from "@/components/FootnoteList"
import { JsonLd } from "@/components/JsonLd"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import { RecommendedArticles } from "@/components/RecommendedArticles"
import { ReadingBeacon } from "@/components/ReadingBeacon"
import RichText from "@/components/RichText"
import { TableOfContents, TableOfContentsProvider } from "@/components/TableOfContents"
import { TopicsList } from "@/components/Topics/TopicsList"
import { Separator } from "@/components/ui/separator"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import { ArticleHero } from "@/heros/ArticleHero"
import { MathJaxProvider } from "@/providers/MathJaxProvider"
import { generateMeta } from "@/utilities/generateMeta"
import { getPayloadClient } from "@/data/payload"
import { DEFAULT_ASIDES, inheritedAside } from "@/blocks/Panel/aside"
import { RenderPanels } from "@/blocks/Panel/Component"
import { WithAside } from "@/components/Aside"
import { PRERENDER_LIMIT } from "@/utilities/prerender"
import { queryArticleBySlug, querySitePage, queryVolumesForArticles } from "@/data/queries"
import { commentingOf } from "@/plugins/comments"
import { isResolved } from "@/utilities/relationships"
import { buildArticleJsonLd, buildBreadcrumbJsonLd } from "@/utilities/structuredData"

import { isArticlePublished } from "./isArticlePublished"

// Prerendered from generateStaticParams; a slug published since the build is rendered on its
// first request and cached the same way. Saving the article or one of its authors revalidates it.
// The hour is a backstop for what changes without either (a topic renamed, a volume it joined).
export const revalidate = 3600

export async function generateStaticParams(): Promise<{ slug: string | null | undefined }[]> {
  const payload = await getPayloadClient()
  const articles = await payload.find({
    collection: "articles",
    draft: false,
    limit: PRERENDER_LIMIT,
    overrideAccess: false,
    pagination: false,
    sort: "-publishedAt",
    select: {
      slug: true,
    },
  })

  const params = articles.docs.map(({ slug }) => {
    return { slug }
  })

  return params
}

interface Args {
  params: Promise<{
    slug?: string
  }>
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = "" } = await paramsPromise
  const article = await queryArticleBySlug(slug)

  return generateMeta({ doc: article, canonicalPath: `/articles/${slug}` })
}

export default async function Article({ params: paramsPromise }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "" } = await paramsPromise
  const url = "/articles/" + slug
  const article = await queryArticleBySlug(slug)

  if (!article) return <PayloadRedirects url={url} />

  const { footnotes, content, authors, enableMathRendering, topics } = article

  const populatedAuthors = (authors || []).filter(isResolved<User>)

  const [
    [volume],
    tableOfContentsEnabled,
    newsreelEnabled,
    commentsSwitch,
    ssoSwitch,
    published,
    articlesPage,
  ] = await Promise.all([
    queryVolumesForArticles([article.id]),
    isExperimentEnabled("tableOfContents"),
    isExperimentEnabled("newsreel"),
    isPluginEnabled("comments"),
    // Readers sign in to comment, so comments need single sign-on on too.
    isPluginEnabled("sso"),
    // Preview stays on across pages, so it keeps comments wherever readers have them.
    draft ? isArticlePublished(article.id) : true,
    querySitePage("articles"),
  ])
  // The panels at the end of every article: the Articles page's template once one is published,
  // the usual ones until then.
  const endAside = inheritedAside(null, articlesPage?.template, DEFAULT_ASIDES.article)
  // Editors switch an article's comments off in its sidebar; locked ones still show, closed.
  const commentsEnabled = commentsSwitch && ssoSwitch && commentingOf(article) !== "off"
  const showTableOfContents = tableOfContentsEnabled && article.showTableOfContents === true
  const readNext = (
    <>
      {newsreelEnabled && <Newsreel currentArticleSlug={slug} />}
      <RecommendedArticles currentArticleSlug={slug} className="" withNewsreel={newsreelEnabled} />
    </>
  )

  return (
    <>
      <div className="@container/page">
        <article className="mx-auto max-w-5xl min-w-0 space-y-6 px-4">
          <JsonLd
            data={[
              buildArticleJsonLd(article, url, volume),
              buildBreadcrumbJsonLd([{ name: article.meta?.title || article.title, path: url }]),
            ]}
          />
          {/* Allows redirects for valid pages too */}
          <PayloadRedirects disableNotFound url={url} />

          {draft && <LivePreviewListener />}

          <TableOfContentsProvider>
            <ArticleHero
              article={article}
              showTableOfContents={showTableOfContents}
              showComments={commentsEnabled}
            />
            <div
              id="intro"
              className="lg:toc-open:gap-10 xl:toc-open:gap-20 relative flex flex-col justify-between gap-3 lg:flex-row lg:gap-6"
            >
              {showTableOfContents && (
                <ArticleSidebar>
                  <TableOfContents content={content} />
                </ArticleSidebar>
              )}
              <div className="mx-auto w-full max-w-2xl min-w-0 space-y-3">
                <MathJaxProvider enableMathRendering={enableMathRendering}>
                  <RichText data={content} enableGutter={false} className="drop-cap" />
                </MathJaxProvider>
                <EndRule content={content} />
                {/* Reaching here, signed in, counts the article as read. */}
                {!draft && <ReadingBeacon articleId={article.id} />}
                <ArticleFooter>
                  <FootnoteList footnotes={footnotes} />
                  <div className="space-y-4">
                    <Separator />
                    <TopicsList topics={topics} label="Topics:" />
                    <ArticleFooterActions article={article} />
                  </div>
                  <AuthorList aria-label="Article Authors" authors={populatedAuthors} />
                  {commentsEnabled &&
                    (published ? (
                      <Comments articleId={article.id} slug={article.slug ?? undefined} />
                    ) : (
                      <CommentsUnpublished />
                    ))}
                </ArticleFooter>
              </div>
            </div>
          </TableOfContentsProvider>
        </article>
      </div>
      {endAside.length ? (
        // The article's end: what to read next, with the Article layout's panels beside it.
        <div className="container mt-12 max-w-6xl border-t pt-8">
          <WithAside aside={<RenderPanels panels={endAside} />}>{readNext}</WithAside>
        </div>
      ) : (
        <div className="container mt-12 max-w-3xl border-t pt-8">{readNext}</div>
      )}
    </>
  )
}
