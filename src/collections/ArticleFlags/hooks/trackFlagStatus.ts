import type { CollectionBeforeChangeHook } from "payload"

import { isEditor } from "@/access/roles"
import type { ArticleFlag, User } from "@/payload-types"

/** Records who flagged an article, who fixed it, and who it waits on first. */
export const trackFlagStatus: CollectionBeforeChangeHook<ArticleFlag> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  const user = req.user as User | null
  if (operation === "create") {
    data.flaggedBy = user?.id ?? null
    // A writer who flags an article is asking an editor for help, and only editors close flags.
    const askingForHelp = user && !isEditor(user)
    data.waitingOn = askingForHelp ? "editor" : "writers"
    if (askingForHelp) data.status = "open"
  }

  const status = data.status ?? originalDoc?.status ?? "open"
  if (status === originalDoc?.status) return data

  if (status === "fixed") {
    data.fixedBy = user?.id ?? null
    data.fixedAt = new Date().toISOString()
  } else {
    data.fixedBy = null
    data.fixedAt = null
    // Reopened: its writers can answer again, whatever was said last.
    if (operation === "update") data.waitingOn = "writers"
  }
  return data
}
