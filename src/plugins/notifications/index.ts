import { registerPlugin } from "@/utilities/registerPlugin"

import { inboxCollection } from "./inbox/collection"

import type { NotificationsOptions } from "./types"

export type {
  NotificationItem,
  NotificationSource,
  NotificationsOptions,
  NotificationType,
} from "./types"

/**
 * A bell beside the account avatar in the admin header: what's new for the logged-in user,
 * from each source, with an unread count and per-type muting kept in their Payload
 * preferences. The docs plugin is the first source. Notices for one user (an article of
 * theirs published) are kept in its inbox collection (`./inbox`).
 */
export const notificationsPlugin = registerPlugin<NotificationsOptions>({
  slug: "notifications",
  manifest: {
    name: "Notifications",
    source: "src/plugins/notifications",
    description:
      "The bell beside the avatar in the admin header: help docs and other news for each staff member.",
    beta: {},
    switch: {
      label: "Notifications bell",
      description: "The bell beside the avatar in the admin header.",
      defaultValue: false,
    },
    privacy: {
      staff: [
        {
          data: "What you've read in the bell",
          purpose:
            "Which notifications you've read and which kinds you've muted, to show the rest.",
          stored: "Kept in our database, with your admin preferences.",
          kept: "Until your account is deleted.",
          control: "Change what's muted in the bell.",
        },
      ],
    },
  },
  plugin: ({ config, plugins: _plugins, ...options }) => ({
    ...config,
    // `custom` stays on the server, so the sources' functions never reach the client config.
    custom: { ...config.custom, notifications: options },
    // Added even when the plugin is disabled, so turning it off doesn't change the schema.
    collections: [...(config.collections ?? []), inboxCollection],
    admin: {
      ...config.admin,
      components: {
        ...config.admin?.components,
        // Config-level actions render after a view's own, so the bell sits next to the avatar.
        actions: [
          ...(config.admin?.components?.actions ?? []),
          "@/plugins/notifications/NotificationsBell#NotificationsBell",
        ],
      },
    },
  }),
})
