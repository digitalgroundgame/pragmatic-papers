import type { UIFieldServerProps } from "payload"

import type { User } from "@/payload-types"

import { canManageArticleFlags, worksOnArticle } from "../access"
import { FLAG_PERSON_FIELDS, flagPerson } from "../people"
import { ARTICLE_FLAGS_SLUG } from "../reasons"
import { flagView } from "../view"
import { ArticleFlagPanel } from "./ArticleFlagPanel"

/** In an article's sidebar, for its writers and editors: its flags, and the form to raise one. */
export async function ArticleFlagField({
  id,
  data,
  req,
}: UIFieldServerProps): Promise<React.ReactNode> {
  // Trashing closes the flag, and `worksOnArticle` can't find a trashed article.
  if (id === undefined || data?.deletedAt) return null
  const canManage = await canManageArticleFlags({ req })
  if (!canManage && !(await worksOnArticle(id, { req }))) return null
  const viewer = await req.payload.findByID({
    collection: "users",
    id: (req.user as User).id,
    select: FLAG_PERSON_FIELDS,
    depth: 0,
    overrideAccess: true,
    req,
  })
  const { docs } = await req.payload.find({
    collection: ARTICLE_FLAGS_SLUG,
    where: { article: { equals: id } },
    sort: ["status", "-createdAt"],
    populate: { users: FLAG_PERSON_FIELDS },
    depth: 1,
    limit: 50,
    pagination: false,
    // Checked above against the latest version, which the read rule can't see.
    overrideAccess: true,
    req,
  })
  return (
    <ArticleFlagPanel
      canManage={canManage}
      viewer={flagPerson(viewer)}
      articleId={id}
      initialFlags={docs.map(flagView)}
    />
  )
}
