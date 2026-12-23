import type { UIFieldServerProps } from "payload"

import type { User } from "@/payload-types"

import { canManageArticleFlags, canReadArticleFlags } from "../access"
import { articlePeople } from "../articlePeople"
import { ARTICLE_FLAGS_SLUG } from "../reasons"
import { ArticleFlagPanel } from "./ArticleFlagPanel"

/** In an article's sidebar: its open flag, for its writers too, or an editor's form to flag it. */
export async function ArticleFlagField({
  id,
  data,
  req,
}: UIFieldServerProps): Promise<React.ReactNode> {
  // Trashing closes the flag, and `articlePeople` can't find a trashed article.
  if (id === undefined || data?.deletedAt || !(await canReadArticleFlags({ req }))) return null
  const canManage = await canManageArticleFlags({ req })
  if (!canManage) {
    const { people } = await articlePeople(id, req)
    if (!people.includes((req.user as User).id)) return null
  }
  const { docs } = await req.payload.find({
    collection: ARTICLE_FLAGS_SLUG,
    where: { article: { equals: id }, status: { equals: "open" } },
    select: { reasons: true, note: true, createdAt: true, flaggedBy: true },
    populate: { users: { name: true } },
    depth: 1,
    limit: 1,
    pagination: false,
    // Checked above against the latest version, which the read rule can't see.
    overrideAccess: true,
    req,
  })
  const flag = docs[0]
  if (!flag && !canManage) return null
  return (
    <ArticleFlagPanel
      canManage={canManage}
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
