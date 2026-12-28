import type { Field, FieldAccess } from "payload"

import { ownDefault } from "@/utilities/startWithUsersDefault"

import type { ResolvedCommentsConfig } from "./types"

/** The field the plugin adds to each document comments are on. */
export const COMMENTING_FIELD = "commenting"

/** The field it adds to users: what `COMMENTING_FIELD` starts as on documents they create. */
export const DEFAULT_COMMENTING_FIELD = "defaultCommenting"

/**
 * Whether a document takes comments. `open`: anyone signed in comments. `locked`: its comments
 * stay readable, but nobody adds or replies to one. `off`: no comments show at all.
 */
export const COMMENTING = ["open", "locked", "off"] as const
export type Commenting = (typeof COMMENTING)[number]

const options = [
  { label: "Open", value: "open" },
  { label: "Locked", value: "locked" },
  { label: "Off", value: "off" },
]

// Hidden while comments are switched off, where the choice would do nothing. A field's
// `condition` can't ask the switch (it's synchronous), so a server component does.
const component = (config: ResolvedCommentsConfig) => ({
  Field: {
    path: "@/plugins/comments/exports/rsc#CommentingField",
    serverProps: { enabled: config.enabled },
  },
})

/** A document's commenting, `open` when it has none (one made before the field). */
export const commentingOf = (doc: unknown): Commenting => {
  const value = (doc as Record<string, unknown> | null | undefined)?.[COMMENTING_FIELD]
  return COMMENTING.includes(value as Commenting) ? (value as Commenting) : "open"
}

/**
 * The sidebar choice made per document: open, locked or off. Moderators make it, and whoever
 * `commentingEditors` lets. It's hidden while the plugin is off (`CommentingField`), keeping
 * its value.
 */
export function commentingField(config: ResolvedCommentsConfig): Field {
  // Field access answers yes or no; a rule that answers a query counts as no.
  const chooses: FieldAccess = async (args) =>
    (await config.moderators({ req: args.req } as Parameters<typeof config.moderators>[0])) ===
      true || (await config.commentingEditors(args)) === true
  return {
    name: COMMENTING_FIELD,
    label: "Comments",
    type: "select",
    defaultValue: "open",
    options,
    access: { create: chooses, update: chooses },
    admin: {
      position: "sidebar",
      components: component(config),
      description:
        "Locked keeps its comments readable but closes them to new comments and replies. Off hides them. Readers see the change once it's published.",
    },
  }
}

/** What the documents someone creates start with, chosen on their own account. */
export function defaultCommentingField(config: ResolvedCommentsConfig): Field {
  const own = ownDefault(config.admins)
  return {
    name: DEFAULT_COMMENTING_FIELD,
    label: "Comments on my new articles",
    type: "select",
    defaultValue: "open",
    options,
    access: { read: own, update: own },
    admin: {
      position: "sidebar",
      condition: (user) => config.writes(user),
      components: component(config),
      description:
        "What the articles you create start with. You can change it on each one, and articles you already have stay as they are.",
    },
  }
}
