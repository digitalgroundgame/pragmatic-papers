import type { CollectionConfig } from "payload"

export const INBOX_SLUG = "notification-inbox"

/**
 * Notifications meant for one user, such as "your article is live". Sources that announce
 * something shared (help docs) read their own collections; this holds what only happened to
 * someone. Written by the server through `notify`, read by `inboxSource`, never through the API.
 */
export const inboxCollection: CollectionConfig = {
  slug: INBOX_SLUG,
  labels: { singular: "Notification", plural: "Notifications" },
  admin: {
    group: "System",
    hidden: true,
    useAsTitle: "title",
    defaultColumns: ["title", "user", "type", "date"],
  },
  access: {
    // A user reads only their own; the bell reads with the Local API on their behalf.
    read: ({ req }) => (req.user ? { user: { equals: req.user.id } } : false),
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    // Not required, so deleting a user clears it (Payload sets the column to null) rather
    // than failing on it. The bell only reads rows by user, so an emptied one is never shown.
    {
      name: "user",
      type: "relationship",
      relationTo: "users",
      index: true,
    },
    // The source's type slug, which the user can mute in the bell.
    { name: "type", type: "text", required: true, index: true },
    // What it's about within its type (an article's id), so one thing notifies a user once.
    { name: "key", type: "text", required: true },
    { name: "title", type: "text", required: true },
    { name: "summary", type: "text" },
    { name: "href", type: "text", required: true },
    { name: "date", type: "date", required: true },
  ],
}
