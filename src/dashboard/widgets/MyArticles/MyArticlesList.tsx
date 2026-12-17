import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { LinkButton } from "@/components/ui/link-button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatLongDate, formatTimeAgo } from "@/utilities/formatDate"

import type { MyArticle } from "./load"

/** Cells flush with the card's own padding. */
const EDGE = "first:pl-0 last:pr-0"

export interface MyArticlesListProps {
  articles: MyArticle[]
  /** The admin's base path, `/admin` unless the config moves it. */
  adminRoute: string
}

/** The signed-in staff member's latest articles, with a link to start a new one. */
export function MyArticlesList({ articles, adminRoute }: MyArticlesListProps): React.ReactNode {
  const collection = `${adminRoute}/collections/articles`
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="m-0 text-base">My articles</h2>
        </CardTitle>
        <CardAction>
          <LinkButton href={`${collection}/create`} size="sm">
            New article
          </LinkButton>
        </CardAction>
      </CardHeader>
      <CardContent>
        {articles.length === 0 ? (
          <p className="text-muted-foreground m-0 text-sm">
            Articles you write or are credited on show up here.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={EDGE}>Title</TableHead>
                <TableHead className={EDGE}>Status</TableHead>
                <TableHead className={`${EDGE} text-right`}>Edited</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {articles.map((article) => (
                <TableRow key={article.id}>
                  <TableCell className={`${EDGE} whitespace-normal`}>
                    <a href={`${collection}/${article.id}`} className="text-foreground">
                      {article.title || "Untitled"}
                    </a>
                  </TableCell>
                  <TableCell className={EDGE}>
                    {article.status === "published" ? (
                      <Badge variant="secondary">Published</Badge>
                    ) : (
                      <Badge variant="outline">Draft</Badge>
                    )}
                  </TableCell>
                  <TableCell className={`${EDGE} text-muted-foreground text-right`}>
                    <time dateTime={article.updatedAt} title={formatLongDate(article.updatedAt)}>
                      {formatTimeAgo(article.updatedAt)}
                    </time>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}
