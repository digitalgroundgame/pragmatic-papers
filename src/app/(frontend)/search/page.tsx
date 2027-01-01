import { Tile, TileList } from "@/components/Tile"
import { PageRange } from "@/components/PageRange"
import { Pagination } from "@/components/Pagination"
import type { Media as MediaType } from "@/payload-types"
import { sql } from "@payloadcms/db-postgres"
import type { Metadata } from "next"
import { draftMode } from "next/headers"
import type { PaginatedDocs } from "payload"
import React, { cache } from "react"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NavigationForm } from "@/components/Link/NavigationForm"
import { PageHeader, PageShell } from "@/components/PageShell"
import { MostReadPanel, SearchTipsPanel, TopicsPanel, WithAside } from "@/components/Aside"
import { docPath } from "@/utilities/routes"
import { getPayloadClient } from "@/data/payload"
import { firstParam } from "./firstParam"
import { Byline } from "@/components/Authors/Byline"
import { toBylineAuthor, type BylineAuthor } from "@/components/Authors/BylineAuthor"
import type { User } from "@/payload-types"
import { isResolved, relationshipId } from "@/utilities/relationships"
import { getSiteName } from "@/data/siteName"
import { pageTitle } from "@/utilities/siteName"

interface SearchResult {
  id: number
  title?: string | null
  excerpt?: string | null
  slug?: string | null
  authors?: string | null
  topics?: string | null
  image?: MediaType | number | null
  doc?: { relationTo: string; value: unknown } | null
}

const RESULTS_PER_PAGE = 10
const MAX_QUERY_LENGTH = 200

const querySearch = cache(async (rawQuery: string, page: number) => {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayloadClient()
  const query = rawQuery.slice(0, MAX_QUERY_LENGTH).trim()

  if (!query) {
    return payload.find({
      collection: "search",
      draft,
      depth: 1,
      limit: RESULTS_PER_PAGE,
      page,
      overrideAccess: draft,
      sort: "-priority",
    })
  }

  const offset = (page - 1) * RESULTS_PER_PAGE

  // Using offset means we have to query the total result count separately.
  // You could try to use a window func to avoid making two queries but in some cases
  // this ends up making query performance worse.
  const [ranked, countResult] = await Promise.all([
    payload.db.drizzle.execute<{ id: number; rank: number }>(sql`
      SELECT id,
             ts_rank_cd(search_vector, websearch_to_tsquery('english', ${query})) AS rank
        FROM search
       WHERE search_vector @@ websearch_to_tsquery('english', ${query})
       ORDER BY rank DESC, priority DESC NULLS LAST
       LIMIT ${RESULTS_PER_PAGE} OFFSET ${offset}
    `),
    payload.db.drizzle.execute<{ count: number }>(sql`
      SELECT COUNT(*)::int AS count
        FROM search
       WHERE search_vector @@ websearch_to_tsquery('english', ${query})
    `),
  ])

  const ids = ranked.rows.map((r) => r.id)
  const totalDocs = countResult.rows[0]?.count ?? 0
  const totalPages = Math.max(1, Math.ceil(totalDocs / RESULTS_PER_PAGE))

  const emptyPage: PaginatedDocs<SearchResult> = {
    docs: [],
    totalDocs,
    totalPages,
    page,
    limit: RESULTS_PER_PAGE,
    pagingCounter: offset + 1,
    hasPrevPage: page > 1,
    hasNextPage: page < totalPages,
    prevPage: page > 1 ? page - 1 : null,
    nextPage: page < totalPages ? page + 1 : null,
  }

  if (ids.length === 0) return emptyPage

  const { docs } = await payload.find({
    collection: "search",
    draft,
    depth: 1,
    limit: RESULTS_PER_PAGE,
    where: { id: { in: ids } },
    overrideAccess: draft,
    pagination: false,
  })

  // Preserve ts_rank ordering — payload.find won't honor it.
  const byId = new Map(docs.map((d) => [d.id, d as unknown as SearchResult]))
  const sorted = ids.map((id) => byId.get(id)).filter((d): d is SearchResult => Boolean(d))

  return { ...emptyPage, docs: sorted }
})

const KIND_LABELS: Record<string, string> = { volumes: "Volume", topics: "Topic", pages: "Page" }

/** Topic slugs by name: a search row stores its topics' names only. */
const queryTopicSlugs = cache(async (): Promise<Map<string, string>> => {
  const payload = await getPayloadClient()
  const { docs } = await payload.find({
    collection: "topics",
    pagination: false,
    depth: 0,
    select: { name: true, slug: true },
  })
  return new Map(docs.flatMap((t) => (t.slug ? [[t.name, t.slug] as const] : [])))
})

/** Each result article's authors, for the byline's faces and names, by article id. */
const queryResultAuthors = cache(
  async (articleIds: number[]): Promise<Map<number, BylineAuthor[]>> => {
    if (!articleIds.length) return new Map()
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: "articles",
      where: { id: { in: articleIds } },
      pagination: false,
      depth: 2,
      select: { authors: true },
    })
    return new Map(
      docs.map((a) => [a.id, (a.authors ?? []).filter(isResolved<User>).map(toBylineAuthor)]),
    )
  },
)

// Results pages are endless variations of pages that are already indexed, and Google asks sites
// not to let them into its index. Links on them are still followed.
export async function generateMetadata(): Promise<Metadata> {
  return {
    title: pageTitle("Search", await getSiteName()),
    robots: { index: false, follow: true },
  }
}

interface Args {
  searchParams: Promise<{ q?: string | string[]; p?: string | string[] }>
}

export default async function SearchPage({ searchParams }: Args): Promise<React.ReactNode> {
  const params = await searchParams
  const q = firstParam(params.q) ?? ""
  const p = firstParam(params.p)
  let page = Number(p) || 1
  // A safe integer keeps the offset in plain digits: past 1e21 it prints as "1e+21", which
  // Postgres rejects as a bigint.
  if (!Number.isSafeInteger(page) || page < 1) page = 1

  const [{ docs, totalDocs, totalPages, page: currentPage }, topicSlugs] = await Promise.all([
    querySearch(q, page),
    queryTopicSlugs(),
  ])
  const articleIdOf = (r: SearchResult): number | null =>
    r.doc?.relationTo === "articles" ? relationshipId(r.doc.value as number | { id: number }) : null
  const authorsByArticle = await queryResultAuthors(
    docs.map(articleIdOf).filter((id): id is number => id != null),
  )

  return (
    <>
      <Breadcrumbs shell items={[{ name: "Search", path: "/search" }]} />
      <PageShell as="div">
        <PageHeader title="Search" />
        <WithAside
          aside={
            <>
              <SearchTipsPanel />
              <TopicsPanel />
              <MostReadPanel />
            </>
          }
        >
          <NavigationForm action="/search" className="flex gap-2">
            <Input
              // Follows the URL: a client-side Back to an earlier search would keep this one's words.
              key={q}
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Search…"
              aria-label="Search the site"
            />
            <Button type="submit">Search</Button>
          </NavigationForm>

          {q && (
            <div className="flex items-center justify-between">
              <PageRange
                collectionLabels={{ plural: "Results", singular: "Result" }}
                currentPage={currentPage}
                limit={RESULTS_PER_PAGE}
                totalDocs={totalDocs}
              />
            </div>
          )}

          {docs.length > 0 ? (
            <>
              <TileList>
                {docs.map((result: SearchResult) => {
                  const relationTo = result.doc?.relationTo ?? ""
                  const topicNames = result.topics ? result.topics.split(", ") : []
                  return (
                    <Tile
                      key={result.id}
                      as="h2"
                      href={docPath(relationTo, result.slug ?? "")}
                      title={result.title}
                      summary={result.excerpt}
                      image={result.image}
                      byline={(() => {
                        const id = articleIdOf(result)
                        const authors = id != null ? authorsByArticle.get(id) : undefined
                        return authors?.length ? <Byline size="sm" authors={authors} /> : null
                      })()}
                      // Articles are most results; only say what kind the others are.
                      meta={relationTo === "articles" ? null : KIND_LABELS[relationTo]}
                      badges={topicNames.flatMap((name) => {
                        const slug = topicSlugs.get(name)
                        return slug ? [{ label: name, href: `/topics/${slug}` }] : []
                      })}
                    />
                  )
                })}
              </TileList>

              <Pagination
                page={currentPage}
                totalPages={totalPages}
                buildHref={(pageNum) => `/search?q=${encodeURIComponent(q)}&p=${pageNum}`}
              />
            </>
          ) : q ? (
            <PageRange
              collectionLabels={{ plural: "Results", singular: "Result" }}
              currentPage={currentPage}
              limit={RESULTS_PER_PAGE}
              totalDocs={0}
            />
          ) : null}
        </WithAside>
      </PageShell>
    </>
  )
}
