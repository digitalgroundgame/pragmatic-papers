import React from "react"

import { ReadOnSubstack } from "@/components/ReadOnSubstack"
import { ShareButtons } from "@/components/ShareButtons"
import type { Article } from "@/payload-types"
import { getSiteURL } from "@/utilities/getURL"
import { cn } from "@/utilities/utils"

export interface ArticleFooterActionsProps extends React.HTMLAttributes<HTMLDivElement> {
  article: Pick<Article, "slug" | "title" | "syndicateToSubstack" | "substackUrl">
  /** The article's Like button, which the page renders only while likes are on. */
  like?: React.ReactNode
}

/**
 * What a reader can do once they've finished the article: like it, read it on Substack, when
 * it's there, and share it. The actions bar under the title offers the last two. It closes the
 * topics' section of the footer.
 */
export const ArticleFooterActions: React.FC<ArticleFooterActionsProps> = ({
  article,
  like,
  className,
  ...props
}) => (
  <div
    data-slot="article-footer-actions"
    className={cn("flex flex-wrap items-center gap-2", className)}
    {...props}
  >
    {like}
    <ReadOnSubstack article={article} />
    <ShareButtons
      url={`${getSiteURL()}/articles/${article.slug}`}
      title={article.title}
      showLabel
    />
  </div>
)
