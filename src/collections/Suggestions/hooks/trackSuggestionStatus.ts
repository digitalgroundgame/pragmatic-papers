import type { CollectionBeforeChangeHook } from "payload"

import { isEditor } from "@/access/roles"
import type { Suggestion, User } from "@/payload-types"

/** Records who made a suggestion, who fixed it, and who it waits on first. */
export const trackSuggestionStatus: CollectionBeforeChangeHook<Suggestion> = async ({
  data,
  operation,
  originalDoc,
  req,
}) => {
  const user = req.user as User | null
  if (operation === "create") {
    data.suggestedBy = user?.id ?? null
    // A writer who makes one is asking an editor for help, and only editors close them.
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
