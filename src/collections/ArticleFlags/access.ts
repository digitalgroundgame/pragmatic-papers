import type { Access, AccessArgs, Where } from "payload"

import { isEditor, isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { User } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import { articlePeople } from "./articlePeople"

const flagsOn = ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  experimentOn({ payload: req.payload, req }, "articleFlags")

export const canManageArticleFlags = async ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  isEditor(req.user as User | null) && (await flagsOn({ req }))

/** Whether the user is staff and works on the article, going by its latest version. */
export const worksOnArticle = async (
  article: number | string,
  { req }: Pick<AccessArgs, "req">,
): Promise<boolean> => {
  const user = req.user as User | null
  if (!user || !isStaff(user) || !(await flagsOn({ req }))) return false
  return (await articlePeople(article, req)).people.includes(user.id)
}

/**
 * Editors flag any article, and writers their own, to ask for help. The admin asks without
 * `data` whether to show the collection's Create button, which only editors get.
 */
export const canRaiseArticleFlag: Access = async ({ req, data }) => {
  if (await canManageArticleFlags({ req })) return true
  const article = relationshipId(data?.article)
  return article !== null && worksOnArticle(article, { req })
}

/**
 * Writers read the flags on their own articles. This matches the article's own row, so someone
 * credited only in its draft isn't let in here; the sidebar and the notices check the draft.
 */
export const canReadArticleFlags: Access = async ({ req }) => {
  const user = req.user as User | null
  if (!user || !isStaff(user) || !(await flagsOn({ req }))) return false
  if (isEditor(user)) return true
  const own: Where = {
    or: [{ "article.authors": { in: [user.id] } }, { "article.createdBy": { equals: user.id } }],
  }
  return own
}
