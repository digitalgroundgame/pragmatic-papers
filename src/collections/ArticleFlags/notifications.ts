import { isEditor, isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { inboxSource } from "@/plugins/notifications/inbox"
import type { NotificationSource } from "@/plugins/notifications/types"

/** A flag on their own article, or for editors, on any. */
export const ARTICLE_FLAGGED_TYPE = {
  slug: "article-flagged",
  label: "Flagged articles",
  description:
    "When an article of yours is flagged as needing work. Editors hear about every article.",
}

/** Its own type, so an editor can mute every other flag and still hear answers to theirs. */
export const FLAG_READY_TYPE = {
  slug: "article-flag-ready",
  label: "Answers to flags",
  description: "When a writer says an article you flagged is ready for another look.",
}

export const articleFlagNotifications = (): NotificationSource[] => [
  inboxSource({
    type: ARTICLE_FLAGGED_TYPE,
    enabled: async (payload, user) =>
      isStaff(user) && (await experimentOn({ payload }, "articleFlags")),
  }),
  inboxSource({
    type: FLAG_READY_TYPE,
    enabled: async (payload, user) =>
      isEditor(user) && (await experimentOn({ payload }, "articleFlags")),
  }),
]
