import type { UIFieldServerProps } from "payload"

import { canUseArticleFlags } from "../access"
import { ARTICLE_FLAGS_SLUG } from "../reasons"
import { ArticleFlagPanel } from "./ArticleFlagPanel"

/** In an article's sidebar: its open flag, or the form to flag it. Editors only. */
export async function ArticleFlagField({ id, req }: UIFieldServerProps): Promise<React.ReactNode> {
  if (id === undefined || !(await canUseArticleFlags({ req }))) return null
  const { docs } = await req.payload.find({
    collection: ARTICLE_FLAGS_SLUG,
    where: { article: { equals: id }, status: { equals: "open" } },
    depth: 1,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    user: req.user,
    req,
  })
  const flag = docs[0]
  return (
    <ArticleFlagPanel
      articleId={id}
      initialFlag={
        flag
          ? {
              id: flag.id,
              reasons: flag.reasons,
              note: flag.note,
              createdAt: flag.createdAt,
              flaggedBy: typeof flag.flaggedBy === "object" ? flag.flaggedBy?.name : null,
            }
          : null
      }
    />
  )
}
