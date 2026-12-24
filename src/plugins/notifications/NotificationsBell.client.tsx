"use client"

import { usePreferences } from "@payloadcms/ui"
import type React from "react"
import { useState } from "react"

import { NotificationsMenu, type NotificationIndex } from "./NotificationsMenu"
import type { NotificationItem, NotificationsPreference, NotificationType } from "./types"
import { PREFERENCE_KEY, unreadNotifications, visibleNotifications } from "./unread"

interface NotificationsBellClientProps {
  indexes: NotificationIndex[]
  items: NotificationItem[]
  joinedAt?: string
  preference: NotificationsPreference
  types: NotificationType[]
}

/** Keeps what's read, muted and cleared, and saves it to the user's preferences. */
export function NotificationsBellClient({
  indexes,
  items,
  joinedAt,
  preference: initial,
  types,
}: NotificationsBellClientProps): React.ReactNode {
  const { setPreference } = usePreferences()
  const [preference, setLocal] = useState(initial)

  const save = (next: NotificationsPreference) => {
    setLocal(next)
    void setPreference<NotificationsPreference>(PREFERENCE_KEY, next)
  }

  const visible = visibleNotifications(items, preference)
  const unread = unreadNotifications(visible, preference.read, joinedAt)

  const markRead = (keys: string[]): void => {
    const read = [...new Set([...preference.read, ...keys])]
    if (read.length !== preference.read.length) save({ ...preference, read })
  }

  return (
    <NotificationsMenu
      indexes={indexes.filter((index) => !preference.muted.includes(index.type))}
      items={visible}
      muted={preference.muted}
      types={types}
      unread={unread}
      onOpen={(key) => markRead([key])}
      onClear={(key) => save({ ...preference, cleared: [...preference.cleared, key] })}
      onMarkAllRead={() => markRead(unread)}
      onMutedChange={(muted) => save({ ...preference, muted })}
    />
  )
}
