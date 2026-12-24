import type { Access, AccessArgs, Where } from "payload"

import { isEditor, isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { User } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import { articlePeople } from "./articlePeople"

const suggestionsOn = ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  experimentOn({ payload: req.payload, req }, "suggestions")

export const canManageSuggestions = async ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  isEditor(req.user as User | null) && (await suggestionsOn({ req }))

/** Whether the user is staff and works on the article, going by its latest version. */
export const worksOnArticle = async (
  article: number | string,
  { req }: Pick<AccessArgs, "req">,
): Promise<boolean> => {
  const user = req.user as User | null
  if (!user || !isStaff(user) || !(await suggestionsOn({ req }))) return false
  return (await articlePeople(article, req)).people.includes(user.id)
}

/**
 * Editors make suggestions on any article, and writers on their own, to ask for help. The admin asks without
 * `data` whether to show the collection's Create button, which only editors get.
 */
export const canRaiseSuggestion: Access = async ({ req, data }) => {
  if (await canManageSuggestions({ req })) return true
  const article = relationshipId(data?.article)
  return article !== null && worksOnArticle(article, { req })
}

/**
 * Writers read the suggestions on their own articles. This matches the article's own row, so someone
 * credited only in its draft isn't let in here; the sidebar and the notices check the draft.
 */
export const canReadSuggestions: Access = async ({ req }) => {
  const user = req.user as User | null
  if (!user || !isStaff(user) || !(await suggestionsOn({ req }))) return false
  if (isEditor(user)) return true
  const own: Where = {
    or: [{ "article.authors": { in: [user.id] } }, { "article.createdBy": { equals: user.id } }],
  }
  return own
}
