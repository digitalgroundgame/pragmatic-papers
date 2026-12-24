import type { NotificationItem, NotificationsPreference } from "./types"

/** The payload-preferences key the bell keeps its state under. */
export const PREFERENCE_KEY = "notifications"

export const itemKey = (item: Pick<NotificationItem, "type" | "id">): string =>
  `${item.type}:${item.id}`

const day = (iso: string | undefined): string => iso?.slice(0, 10) ?? ""

/** The bell lists this many of each type. */
export const PER_TYPE = 8

/** What the bell lists: the newest of each type the user hasn't muted, less what they cleared. */
export const visibleNotifications = (
  items: NotificationItem[],
  { muted, cleared }: Pick<NotificationsPreference, "muted" | "cleared">,
): NotificationItem[] => {
  const listed = new Map<string, number>()
  return items
    .filter((item) => !muted.includes(item.type) && !cleared.includes(itemKey(item)))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .filter(({ type }) => {
      const count = (listed.get(type) ?? 0) + 1
      listed.set(type, count)
      return count <= PER_TYPE
    })
}

/**
 * The keys of `items` that count as unread: not opened, and dated no earlier than the day
 * the account was made, so someone joining the staff doesn't start with every doc ever written.
 */
export const unreadNotifications = (
  items: NotificationItem[],
  read: string[],
  userCreatedAt: string | undefined,
): string[] => {
  const joined = day(userCreatedAt)
  return items
    .filter((item) => !read.includes(itemKey(item)) && day(item.date) >= joined)
    .map(itemKey)
}

const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : []

/** A stored preference, or nothing read, muted or cleared when it's missing or malformed. */
export const parsePreference = (value: unknown): NotificationsPreference => {
  const stored = (value ?? {}) as Partial<Record<keyof NotificationsPreference, unknown>>
  return {
    read: strings(stored.read),
    muted: strings(stored.muted),
    cleared: strings(stored.cleared),
  }
}

/** "October 18, 2026": the calendar day, read in UTC so it isn't shifted a day. */
export const formatNotificationDate = (date: string): string =>
  new Date(`${day(date)}T00:00:00Z`).toLocaleDateString("en-US", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
    year: "numeric",
  })
