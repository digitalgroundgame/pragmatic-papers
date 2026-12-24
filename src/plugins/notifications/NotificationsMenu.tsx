"use client"

import { CheckboxInput } from "@payloadcms/ui"
import { Button } from "@payloadcms/ui/elements/Button"
import { Popup } from "@payloadcms/ui/elements/Popup"
import { GearIcon } from "@payloadcms/ui/icons/Gear"
import { Bell } from "lucide-react"
import type React from "react"
import { useId, useState } from "react"

import type { NotificationItem, NotificationType } from "./types"
import { formatNotificationDate, itemKey } from "./unread"

import "./NotificationsMenu.css"

/** A footer link to everything of one type. */
export interface NotificationIndex {
  type: string
  label: string
  href: string
}

interface NotificationsMenuProps {
  /** Newest first, muted types already left out. */
  items: NotificationItem[]
  /** `type:id` keys of the items to mark unread and count on the bell. */
  unread: string[]
  types: NotificationType[]
  muted: string[]
  indexes: NotificationIndex[]
  /** An item was opened, or its dot clicked. */
  onRead: (key: string) => void
  onMarkAllRead: () => void
  onMutedChange: (muted: string[]) => void
}

interface NotificationProps {
  item: NotificationItem
  isUnread: boolean
  onOpen: () => void
}

/** Decorative: the byline after it names who it is. Initials when the picture doesn't load. */
function Avatar({ url, initials }: NonNullable<NotificationItem["avatar"]>): React.JSX.Element {
  const [failed, setFailed] = useState(false)
  return url && !failed ? (
    // eslint-disable-next-line @next/next/no-img-element -- a remote picture, 16px wide
    <img
      className="notifications-menu__avatar"
      src={url}
      alt=""
      width={16}
      height={16}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <span aria-hidden className="notifications-menu__avatar">
      {initials}
    </span>
  )
}

function Notification({ item, isUnread, onOpen }: NotificationProps): React.JSX.Element {
  const content = (
    <>
      {item.image && (
        <span className="notifications-menu__thumbnail">
          {/* Decorative: the title beside it says what it's about. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- already a small size */}
          <img
            src={item.image.url}
            alt=""
            loading="lazy"
            width={96}
            height={96}
            style={{ objectPosition: item.image.position }}
          />
        </span>
      )}
      <span className="notifications-menu__text">
        <span className="notifications-menu__title">
          {item.title}
          {isUnread && <span className="notifications-bell__label"> (unread)</span>}
        </span>
        {item.summary && <span className="notifications-menu__summary">{item.summary}</span>}
        <span className="notifications-menu__date">
          <time dateTime={item.date.slice(0, 10)}>{formatNotificationDate(item.date)}</time>
          {item.byline && (
            <>
              <span>·</span>
              {item.avatar && <Avatar {...item.avatar} />}
              <span>{item.byline}</span>
            </>
          )}
        </span>
        {item.showMe && (
          // `extraButtonProps`, because Button's own onClick stops a link from opening.
          <span className="notifications-menu__actions">
            <Button
              el="anchor"
              url={item.showMe}
              size="small"
              margin={false}
              aria-label={`Show me: ${item.title}`}
              extraButtonProps={{ onClick: onOpen }}
            >
              Show me
            </Button>
            <Button
              el="anchor"
              url={item.href}
              newTab
              buttonStyle="secondary"
              size="small"
              margin={false}
              aria-label={`Read more: ${item.title}`}
              extraButtonProps={{ onClick: onOpen }}
            >
              Read more
            </Button>
          </span>
        )}
      </span>
    </>
  )
  // Two things to do with it, so an item with a tour isn't one link: Show me stays in this tab
  // (a tour runs in the admin), Read more opens a new one like other items.
  return item.showMe ? (
    <div className="notifications-menu__item">{content}</div>
  ) : (
    <a
      className="notifications-menu__item"
      href={item.href}
      target="_blank"
      rel="noopener"
      onClick={onOpen}
    >
      {content}
    </a>
  )
}

/** The bell and its dropdown: what's new, or with the gear, which types to show. */
export function NotificationsMenu({
  items,
  unread,
  types,
  muted,
  indexes,
  onRead,
  onMarkAllRead,
  onMutedChange,
}: NotificationsMenuProps): React.ReactNode {
  const id = useId()
  const [view, setView] = useState<"list" | "settings">("list")

  const count = unread.length
  const settings = view === "settings"

  return (
    <Popup
      buttonClassName="notifications-bell"
      portalClassName="notifications-popup"
      horizontalAlign="right"
      onToggleOpen={() => setView("list")}
      button={
        <>
          <Bell aria-hidden />
          <span className="notifications-bell__label">
            {count ? `Notifications, ${count} unread` : "Notifications"}
          </span>
          {count > 0 && (
            <span aria-hidden className="notifications-bell__count">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </>
      }
    >
      <div
        role="dialog"
        aria-labelledby={`${id}-heading`}
        className="notifications-menu"
        data-popup-prevent-close
      >
        <div className="notifications-menu__header">
          <h2 id={`${id}-heading`} className="notifications-menu__heading">
            {settings ? "Notify me about" : "What's new"}
          </h2>
          {!settings && count > 0 && (
            <Button buttonStyle="subtle" size="small" margin={false} onClick={onMarkAllRead}>
              Mark all as read
            </Button>
          )}
          <Button
            buttonStyle="icon-label"
            icon={<GearIcon />}
            margin={false}
            aria-label="Notification settings"
            extraButtonProps={{ "aria-pressed": settings }}
            onClick={() => setView(settings ? "list" : "settings")}
          />
        </div>
        <div className="notifications-menu__body">
          {settings ? (
            <div className="notifications-menu__types">
              {types.map((type) => (
                <CheckboxInput
                  key={type.slug}
                  id={`${id}-${type.slug}`}
                  checked={!muted.includes(type.slug)}
                  onToggle={(event) =>
                    onMutedChange(
                      event.target.checked
                        ? muted.filter((slug) => slug !== type.slug)
                        : [...muted, type.slug],
                    )
                  }
                  Label={
                    <label
                      htmlFor={`${id}-${type.slug}`}
                      className="notifications-menu__type-label"
                    >
                      {type.label}
                      {type.description && (
                        <span className="notifications-menu__type-description">
                          <br />
                          {type.description}
                        </span>
                      )}
                    </label>
                  }
                />
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="notifications-menu__empty">Nothing new.</p>
          ) : (
            <ul className="notifications-menu__list">
              {items.map((item) => {
                const key = itemKey(item)
                const isUnread = unread.includes(key)
                return (
                  <li
                    key={key}
                    className={item.image ? undefined : "notifications-menu__no-thumbnail"}
                  >
                    {isUnread && (
                      <button
                        type="button"
                        className="notifications-menu__unread"
                        aria-label={`Mark as read: ${item.title}`}
                        title="Mark as read"
                        onClick={(event) => {
                          // The dot goes once it's read, and would take keyboard focus with it.
                          event.currentTarget.parentElement?.querySelector("a")?.focus()
                          onRead(key)
                        }}
                      />
                    )}
                    <Notification item={item} isUnread={isUnread} onOpen={() => onRead(key)} />
                  </li>
                )
              })}
            </ul>
          )}
        </div>
        {!settings && indexes.length > 0 && (
          <div className="notifications-menu__footer">
            {indexes.map((index) => (
              <a key={index.type} href={index.href} target="_blank" rel="noopener">
                {index.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </Popup>
  )
}
