import type { Payload } from "payload"

import { hasRoleOrAdmin, type Role } from "@/access/roles"
import type { NotificationSource } from "@/plugins/notifications"

/**
 * One "Docs to write" list: a GitHub issue that `.github/workflows/docs-to-write.yml` keeps,
 * holding the features merged since a release candidate that need a help doc, each with a
 * research brief.
 */
export interface DocsToWriteList {
  number: number
  title: string
  body: string
  url: string
  updatedAt: string
}

export interface DocsToWriteOptions {
  /** The open lists, e.g. read from GitHub and cached by the host. */
  lists: () => Promise<DocsToWriteList[]>
  /** Who's told. Admins always are. */
  roles?: Role[]
  enabled?: (payload: Payload) => boolean | Promise<boolean>
}

const ITEMS_START = "<!-- docs-to-write:items -->"
const ITEMS_END = "<!-- /docs-to-write:items -->"

/** The PR numbers on a list nobody has ticked off yet. */
export function unwritten(body: string): number[] {
  const start = body.indexOf(ITEMS_START)
  const end = body.indexOf(ITEMS_END)
  if (start < 0 || end < start) return []
  return [...body.slice(start, end).matchAll(/^- \[ \] #(\d+)/gm)].map(([, pr]) => Number(pr))
}

/**
 * The bell's reminder of help docs still to write: one item per open list with features left
 * on it, linking to the list. Its id changes when a feature is added, so a new one shows as
 * unread again; ticking one off doesn't.
 */
export const docsToWriteNotifications = ({
  lists,
  roles = ["chief-editor", "editor"],
  enabled,
}: DocsToWriteOptions): NotificationSource => ({
  type: {
    slug: "docs-to-write",
    label: "Docs to write",
    description: "Features that shipped without a help doc, each with research notes.",
  },
  enabled,
  itemsFor: async ({ payload, user }) => {
    if (!hasRoleOrAdmin(user, roles)) return []
    const open = await lists().catch((error: unknown) => {
      payload.logger.warn({ err: error }, "Couldn't read the Docs to write lists")
      return []
    })
    return open.flatMap((list) => {
      const left = unwritten(list.body)
      if (left.length === 0) return []
      return [
        {
          id: `${list.number}:${Math.max(...left)}`,
          title: `${left.length} ${left.length === 1 ? "feature needs" : "features need"} a help doc`,
          summary: `${list.title}. Each has research notes to write it from.`,
          href: list.url,
          date: list.updatedAt,
        },
      ]
    })
  },
})
