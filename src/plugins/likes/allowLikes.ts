import type { CheckboxField } from "payload"

import { ownDefault } from "@/utilities/startWithUsersDefault"

import { ALLOW_LIKES_FIELD, DEFAULT_ALLOW_LIKES_FIELD } from "./constants"
import type { ResolvedLikesConfig } from "./types"

/** Whether a document takes likes. One made before the field does. */
export const allowsLikes = (doc: unknown): boolean =>
  (doc as Record<string, unknown> | null | undefined)?.[ALLOW_LIKES_FIELD] !== false

// Hidden while likes are switched off, keeping its value. A field's `condition` can't ask the
// switch (it's synchronous), so a server component does.
const component = (config: ResolvedLikesConfig) => ({
  Field: {
    path: "@/plugins/likes/exports/rsc#AllowLikesField",
    serverProps: { enabled: config.enabled },
  },
})

/** The sidebar choice made per document, by whoever `likesEditors` lets. */
export const allowLikesField = (config: ResolvedLikesConfig): CheckboxField => ({
  name: ALLOW_LIKES_FIELD,
  label: "Allow likes",
  type: "checkbox",
  defaultValue: true,
  access: { create: config.likesEditors, update: config.likesEditors },
  admin: {
    position: "sidebar",
    components: component(config),
    description:
      "Unticked, the article has no Like button. Readers see the change once it's published.",
  },
})

/** What the documents someone creates start with, chosen on their own account. */
export function defaultAllowLikesField(config: ResolvedLikesConfig): CheckboxField {
  const own = ownDefault(config.admins)
  return {
    name: DEFAULT_ALLOW_LIKES_FIELD,
    label: "Allow likes on my new articles",
    type: "checkbox",
    defaultValue: true,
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
