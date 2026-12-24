"use client"

import { CheckboxInput } from "@payloadcms/ui"
import { Button } from "@payloadcms/ui/elements/Button"
import { Popup } from "@payloadcms/ui/elements/Popup"
import { GearIcon } from "@payloadcms/ui/icons/Gear"
import { XIcon } from "@payloadcms/ui/icons/X"
import { Bell } from "lucide-react"
import type React from "react"
import { useId, useState } from "react"

import { AvatarChain } from "@/collections/Users/components/AdminAvatar/AvatarChain"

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
  onOpen: (key: string) => void
  /** Takes an item off this user's list for good. */
  onClear: (key: string) => void
  onMarkAllRead: () => void
  onMutedChange: (muted: string[]) => void
}

interface NotificationProps {
  item: NotificationItem
  isUnread: boolean
  onOpen: () => void
}

function Notification({ item, isUnread, onOpen }: NotificationProps): React.JSX.Element {
  const dot = isUnread && <span aria-hidden className="notifications-menu__unread" />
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
          {dot}
        </span>
      )}
      <span className="notifications-menu__text">
        {/* Inline, so a long title wraps under the dot rather than beside it. */}
        <span className="notifications-menu__title">
          {!item.image && dot}
          {item.title}
          {isUnread && <span className="notifications-bell__label"> (unread)</span>}
        </span>
        {item.summary && <span className="notifications-menu__summary">{item.summary}</span>}
        <span className="notifications-menu__date">
          <time dateTime={item.date.slice(0, 10)}>{formatNotificationDate(item.date)}</time>
          {item.byline && (
            <>
              <span>·</span>
              {item.avatar && (
                <AvatarChain
                  sources={item.avatar.url ? [item.avatar.url] : []}
                  initials={item.avatar.initials}
                />
              )}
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

/** Before an item goes, moves focus to the next one's X (or the last's), or the panel when none is left. */
function focusNeighbour(button: Element): void {
  const item = button.closest("li")
  const neighbour = item?.nextElementSibling ?? item?.previousElementSibling
  const target =
    neighbour?.querySelector<HTMLElement>(".notifications-menu__clear") ??
    button.closest<HTMLElement>("[role=dialog]")
  target?.focus()
}

/** The bell and its dropdown: what's new, or with the gear, which types to show. */
export function NotificationsMenu({
  items,
  unread,
  types,
  muted,
  indexes,
  onOpen,
  onClear,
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
        tabIndex={-1}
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
                return (
                  <li key={key}>
                    <Notification
                      item={item}
                      isUnread={unread.includes(key)}
                      onOpen={() => onOpen(key)}
                    />
                    <Button
                      buttonStyle="none"
                      className="notifications-menu__clear"
                      margin={false}
                      aria-label={`Clear: ${item.title}`}
                      onClick={(event) => {
                        focusNeighbour(event.currentTarget)
                        onClear(key)
                      }}
                    >
                      <XIcon />
                    </Button>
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
