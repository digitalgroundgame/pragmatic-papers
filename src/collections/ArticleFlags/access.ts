import type { Access, AccessArgs, Where } from "payload"

import { isEditor, isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import type { User } from "@/payload-types"

const flagsOn = ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  experimentOn({ payload: req.payload, req }, "articleFlags")

export const canManageArticleFlags = async ({ req }: Pick<AccessArgs, "req">): Promise<boolean> =>
  isEditor(req.user as User | null) && (await flagsOn({ req }))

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
