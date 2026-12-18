import { Button } from "@payloadcms/ui/elements/Button"
import { Pill } from "@payloadcms/ui/elements/Pill"
import { Table } from "@payloadcms/ui/elements/Table"
import type { ClientField, Column } from "payload"

import { formatLongDate, formatTimeAgo } from "@/utilities/formatDate"

import type { MyArticle } from "./load"
import "./MyArticlesList.css"

const baseClass = "my-articles"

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

/**
 * The signed-in staff member's latest articles, with a link to start a new one. Built from
 * Payload's own Table, Pill and Button, so it reads like the admin's list views.
 */
export function MyArticlesList({ articles, adminRoute }: MyArticlesListProps): React.ReactNode {
  const collection = `${adminRoute}/collections/articles`
  return (
    <section className={baseClass}>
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
              articles.map((article) =>
                article.status === "published" ? (
                  <Pill key={article.id} pillStyle="success" size="small">
                    Published
                  </Pill>
                ) : (
                  <Pill key={article.id} pillStyle="light-gray" size="small">
                    Draft
                  </Pill>
                ),
              ),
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
