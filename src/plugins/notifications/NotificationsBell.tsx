import type { User } from "@/payload-types"
import { isPluginOn } from "@/utilities/registerPlugin"
import type { ServerProps } from "payload"
import type React from "react"

import { NotificationsBellClient } from "./NotificationsBell.client"
import type { NotificationItem, NotificationsOptions } from "./types"
import { itemKey, parsePreference, PER_TYPE, PREFERENCE_KEY } from "./unread"

/** Sent for each type: what the bell lists, and as many again to move up as items are cleared. */
const SENT_PER_TYPE = PER_TYPE * 2

/**
 * The admin header's bell. Who sees what is up to each source, so the same sources can later
 * serve readers on the site. Gathers each source's items for the user and reads their read and
 * muted state from preferences here, so the count is right on first paint.
 */
export async function NotificationsBell({ payload, user }: ServerProps): Promise<React.ReactNode> {
  if (!user) return null
  const options = payload.config.custom?.notifications as NotificationsOptions | undefined
  if (!(await isPluginOn(options?.enabled, payload))) return null
  const all = options?.sources ?? []
  const on = await Promise.all(
    all.map((source) => !source.enabled || source.enabled(payload, user as User)),
  )
  const sources = all.filter((_, i) => on[i])
  if (sources.length === 0) return null

  const [lists, preferences] = await Promise.all([
    Promise.all(
      sources.map(async (source): Promise<NotificationItem[]> => {
        try {
          const items = await source.itemsFor({ payload, user: user as User })
          return items.map((item) => ({ ...item, type: source.type.slug }))
        } catch (err) {
          payload.logger.error({ err, type: source.type.slug }, "A notification source failed")
          return []
        }
      }),
    ),
    payload.find({
      collection: "payload-preferences",
      depth: 0,
      limit: 1,
      pagination: false,
      where: {
        and: [
          { key: { equals: PREFERENCE_KEY } },
          { "user.relationTo": { equals: user.collection } },
          { "user.value": { equals: user.id } },
        ],
      },
    }),
  ])

  const preference = parsePreference(preferences.docs[0]?.value)
  const items = lists.flatMap((list) =>
    list.filter((item) => !preference.cleared.includes(itemKey(item))).slice(0, SENT_PER_TYPE),
  )

  return (
    <NotificationsBellClient
      indexes={sources.flatMap((source) =>
        source.index ? [{ type: source.type.slug, ...source.index }] : [],
      )}
      items={items}
      joinedAt={user.createdAt}
      preference={preference}
      types={sources.map((source) => source.type)}
    />
  )
}
