import { isEditor } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { inboxSource } from "@/plugins/notifications/inbox"
import type { NotificationSource } from "@/plugins/notifications/types"

/** The bell type editors can mute: articles another editor flagged. */
export const ARTICLE_FLAGGED_TYPE = {
  slug: "article-flagged",
  label: "Flagged articles",
  description: "When another editor flags an article that needs work.",
}

export const articleFlagNotifications = (): NotificationSource =>
  inboxSource({
    type: ARTICLE_FLAGGED_TYPE,
    enabled: async (payload, user) =>
      isEditor(user) && (await experimentOn({ payload }, "articleFlags")),
  })
