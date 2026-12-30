import { Button } from "@payloadcms/ui/elements/Button"
import { Pill } from "@payloadcms/ui/elements/Pill"
import { StaggeredShimmers } from "@payloadcms/ui/elements/ShimmerEffect"
import { Table } from "@payloadcms/ui/elements/Table"
import type { ClientField, Column } from "payload"

import { formatLongDate, formatTimeAgo } from "@/utilities/formatDate"

import type { MyArticle } from "./load"
import "./MyArticlesList.css"

const baseClass = "my-articles"

/** Labels match Payload's own document status. */
const STATUS: Record<
  MyArticle["status"],
  { label: string; pill: "success" | "warning" | "light-gray" }
> = {
  published: { label: "Published", pill: "success" },
  changed: { label: "Changed", pill: "warning" },
  draft: { label: "Draft", pill: "light-gray" },
}

export interface MyArticlesListProps {
  articles: MyArticle[]
  /** The admin's base path, `/admin` unless the config moves it. */
  adminRoute: string
}

/** A column of Payload's list table, for rows that aren't a collection's fields. */
function column(accessor: string, Heading: string, renderedCells: React.ReactNode[]): Column {
  return {
    accessor,
    active: true,
    Heading,
    renderedCells,
    field: { name: accessor, type: "text" } as ClientField,
  }
}

/** The widget's title and its "New article" link, which need no data. */
function MyArticlesHeader({ collection }: { collection: string }): React.ReactNode {
  return (
    <header className={`${baseClass}__header`}>
      <h2 className={`${baseClass}__title`}>My articles</h2>
      <Button
        el="anchor"
        url={`${collection}/create`}
        buttonStyle="pill"
        size="small"
        margin={false}
      >
        New article
      </Button>
    </header>
  )
}

/** What the widget shows while its articles load: the header, then shimmering rows. */
export function MyArticlesLoading({
  adminRoute,
}: Pick<MyArticlesListProps, "adminRoute">): React.ReactNode {
  return (
    <section className={baseClass} aria-busy="true">
      <MyArticlesHeader collection={`${adminRoute}/collections/articles`} />
      <StaggeredShimmers count={3} height={40} renderDelay={0} />
    </section>
  )
}

/**
 * The signed-in staff member's latest articles, with a link to start a new one. Built from
 * Payload's own Table, Pill and Button, so it reads like the admin's list views.
 */
export function MyArticlesList({ articles, adminRoute }: MyArticlesListProps): React.ReactNode {
  const collection = `${adminRoute}/collections/articles`
  return (
    <section className={baseClass}>
      <MyArticlesHeader collection={collection} />
      {articles.length === 0 ? (
        <p className={`${baseClass}__empty`}>Articles you write or are credited on show up here.</p>
      ) : (
        <Table
          data={articles}
          columns={[
            column(
              "title",
              "Title",
              articles.map((article) => (
                <a key={article.id} href={`${collection}/${article.id}`}>
                  {article.title || "Untitled"}
                </a>
              )),
            ),
            column(
              "_status",
              "Status",
              articles.map((article) => (
                <Pill key={article.id} pillStyle={STATUS[article.status].pill} size="small">
                  {STATUS[article.status].label}
                </Pill>
              )),
            ),
            column(
              "updatedAt",
              "Edited",
              articles.map((article) => (
                <time
                  key={article.id}
                  dateTime={article.updatedAt}
                  title={formatLongDate(article.updatedAt)}
                >
                  {formatTimeAgo(article.updatedAt)}
                </time>
              )),
            ),
          ]}
        />
      )}
    </section>
  )
}
