import { isStaff } from "@/access/roles"
import { experimentOn } from "@/globals/SiteSettings/experimentOn"
import { inboxSource } from "@/plugins/notifications/inbox"
import type { NotificationSource } from "@/plugins/notifications/types"

/** A suggestion on their own article, or for editors, on any. */
export const SUGGESTION_TYPE = {
  slug: "suggestion",
  label: "Suggestions",
  description:
    "When an editor suggests changes to an article of yours. Editors hear about every article.",
}

/** Its own type, so an editor can mute every other suggestion and still hear replies to theirs. */
export const SUGGESTION_MESSAGE_TYPE = {
  slug: "suggestion-message",
  label: "Replies to suggestions",
  description:
    "When a writer says an article is ready for another look after your suggestion, or an editor answers you.",
}

export const suggestionNotifications = (): NotificationSource[] =>
  [SUGGESTION_TYPE, SUGGESTION_MESSAGE_TYPE].map((type) =>
    inboxSource({
      type,
      enabled: async (payload, user) =>
        isStaff(user) && (await experimentOn({ payload }, "suggestions")),
    }),
  )
