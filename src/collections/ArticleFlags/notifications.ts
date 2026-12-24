import { isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { inboxSource } from "@/plugins/notifications/inbox"
import type { NotificationSource } from "@/plugins/notifications/types"

/** The bell type staff can mute: a flag on their own article, or for editors, on any. */
export const ARTICLE_FLAGGED_TYPE = {
  slug: "article-flagged",
  label: "Flagged articles",
  description:
    "When an editor flags an article of yours as needing work. Editors hear about every article.",
}

export const articleFlagNotifications = (): NotificationSource =>
  inboxSource({
    type: ARTICLE_FLAGGED_TYPE,
    enabled: async (payload, user) =>
      isStaff(user) && (await experimentOn({ payload }, "articleFlags")),
  })
