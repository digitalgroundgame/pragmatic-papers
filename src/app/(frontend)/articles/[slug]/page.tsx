import type { Metadata } from "next"
import type { User } from "@/payload-types"
import { draftMode } from "next/headers"
import React from "react"

import { EndRule } from "@/blocks/SquiggleRule/EndRule"
import { ArticleFooter } from "@/components/ArticleFooter"
import { ArticleFooterActions } from "@/components/ArticleFooter/ArticleFooterActions"
import { BlockBoundary } from "@/components/BlockBoundary"
import { ArticleSidebar } from "@/components/ArticleSidebar"
import { AuthorList } from "@/components/Authors/AuthorList"
import { Newsreel } from "@/components/Newsreel"
import { Comments } from "@/components/Comments"
import { CommentsUnpublished } from "@/components/Comments/Unpublished"
import { FootnoteList, stampCitations } from "@/components/FootnoteList"
import { JsonLd } from "@/components/JsonLd"
import { LikesProvider } from "@/components/LikeButton"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import { ReadNext } from "@/components/ReadNext"
import { RecommendedArticles } from "@/components/RecommendedArticles"
import { ReadingBeacon } from "@/components/ReadingBeacon"
import RichText from "@/components/RichText"
import { TableOfContents, TableOfContentsProvider } from "@/components/TableOfContents"
import { TopicsList } from "@/components/Topics/TopicsList"
import { Separator } from "@/components/ui/separator"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import { ArticleHero } from "@/heros/ArticleHero"
import { PageEnter } from "@/components/PageTransition"
import { MathJaxProvider } from "@/providers/MathJaxProvider"
import { generateMeta } from "@/utilities/generateMeta"
import { getPayloadClient } from "@/data/payload"
import { DEFAULT_ASIDES, inheritedAside } from "@/blocks/Panel/aside"
import { RenderPanels } from "@/blocks/Panel/Component"
import { PRERENDER_LIMIT } from "@/utilities/prerender"
import { queryArticleBySlug, querySitePage, queryVolumesForArticles } from "@/data/queries"
import { commentingOf } from "@/plugins/comments"
import { allowsLikes } from "@/plugins/likes"
import { isResolved } from "@/utilities/relationships"
import { buildArticleJsonLd, buildBreadcrumbJsonLd } from "@/utilities/structuredData"

import { isArticlePublished } from "./isArticlePublished"
import { getSiteName } from "@/data/siteName"
import { renamedTitle } from "@/utilities/siteName"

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

  return generateMeta({
    doc: article,
    canonicalPath: `/articles/${slug}`,
    siteName: await getSiteName(),
  })
}

export default async function Article({ params: paramsPromise }: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "" } = await paramsPromise
  const url = "/articles/" + slug
  const article = await queryArticleBySlug(slug)

  if (!article) return <PayloadRedirects url={url} />

  const { footnotes, content, authors, enableMathRendering, topics } = article
  // Gives each footnote marker its own anchor before the text renders, for the list's links back.
  const citations = stampCitations(content)

  const populatedAuthors = (authors || []).filter(isResolved<User>)

  const [
    [volume],
    tableOfContentsEnabled,
    newsreelEnabled,
    commentsSwitch,
    ssoSwitch,
    likesSwitch,
    published,
    articlesPage,
    siteName,
  ] = await Promise.all([
    queryVolumesForArticles([article.id]),
    isExperimentEnabled("tableOfContents"),
    isExperimentEnabled("newsreel"),
    isPluginEnabled("comments"),
    // Readers sign in to comment, so comments need single sign-on on too.
    isPluginEnabled("sso"),
    isPluginEnabled("likes"),
    // Preview stays on across pages, so it keeps comments wherever readers have them.
    draft ? isArticlePublished(article.id) : true,
    querySitePage("articles"),
    getSiteName(),
  ])
  // The panels at the end of every article: the Articles page's template once one is published,
  // the usual ones until then.
  const endAside = inheritedAside(null, articlesPage?.template, DEFAULT_ASIDES.article)
  // Editors switch an article's comments off in its sidebar; locked ones still show, closed.
  const commentsEnabled = commentsSwitch && ssoSwitch && commentingOf(article) !== "off"
  // Sign-ups open with comments, so likes need both switches too (`likesOn`).
  const likesEnabled =
    likesSwitch && commentsSwitch && ssoSwitch && published && allowsLikes(article)
  const showTableOfContents = tableOfContentsEnabled && article.showTableOfContents === true

  return (
    <PageEnter>
      <div className="@container/page">
        <article className="mx-auto max-w-5xl min-w-0 space-y-6 px-4">
          <JsonLd
            data={[
              buildArticleJsonLd(article, url, siteName, volume),
              buildBreadcrumbJsonLd([
                { name: renamedTitle(article.meta?.title || article.title, siteName), path: url },
              ]),
            ]}
          />
          {/* Allows redirects for valid pages too */}
          <PayloadRedirects disableNotFound url={url} />

          {draft && <LivePreviewListener />}

          <LikesProvider enabled={likesEnabled} articleId={article.id} slug={slug}>
            <TableOfContentsProvider>
              <ArticleHero
                article={article}
                showTableOfContents={showTableOfContents}
                showComments={commentsEnabled}
              />
              <div
                id="intro"
                className="lg:toc-open:gap-0 relative flex flex-col justify-between gap-3 lg:flex-row lg:gap-6"
              >
                {showTableOfContents && (
                  // Narrow beside the text, which then keeps its full width, centered in what's left.
                  <ArticleSidebar className="lg:toc-open:mx-0 lg:max-w-64 lg:shrink-0">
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
                    <FootnoteList footnotes={footnotes} citations={citations} />
                    <div className="space-y-4">
                      <Separator />
                      <TopicsList topics={topics} label="Topics:" />
                      <ArticleFooterActions article={article} />
                    </div>
                    <AuthorList aria-label="Article Authors" authors={populatedAuthors} />
                    {commentsEnabled &&
                      (published ? (
                        <BlockBoundary what="The comments">
                          <Comments
                            articleId={article.id}
                            slug={article.slug ?? undefined}
                            siteName={siteName}
                          />
                        </BlockBoundary>
                      ) : (
                        <CommentsUnpublished />
                      ))}
                  </ArticleFooter>
                </div>
              </div>
            </TableOfContentsProvider>
          </LikesProvider>
        </article>
      </div>
      <ReadNext
        reel={newsreelEnabled ? <Newsreel currentArticleSlug={slug} /> : null}
        recommended={
          <RecommendedArticles
            currentArticleSlug={slug}
            className=""
            withNewsreel={newsreelEnabled}
          />
        }
        panels={endAside.length ? <RenderPanels panels={endAside} /> : null}
      />
    </PageEnter>
  )
}
