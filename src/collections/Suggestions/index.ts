import type { CollectionConfig, FieldAccess } from "payload"

import { rowLabel } from "@/fields/rowLabel"

import { canManageSuggestions, canRaiseSuggestion, canReadSuggestions } from "./access"
import { messagesEndpoint } from "./endpoints/messages"
import { clearSuggestionNotices, notifyOfSuggestion } from "./hooks/notifyOfSuggestion"
import { trackSuggestionStatus } from "./hooks/trackSuggestionStatus"
import { SUGGESTIONS_SLUG, SUGGESTION_REASONS, SUGGESTION_TEXT_MAX } from "./reasons"

const MESSAGE_KINDS = [
  { value: "ready", label: "Ready for another look" },
  { value: "not-yet", label: "Not yet" },
  { value: "reply", label: "Reply" },
]

const setByHooks: FieldAccess = () => false

/**
 * What an article needs, said by an editor or by a writer asking for help, and what
 * they've told each other since. A collection rather than article fields, because anyone can
 * read a published article's fields through the API, and changing one on a live article is a
 * live edit.
 */
export const Suggestions: CollectionConfig = {
  slug: SUGGESTIONS_SLUG,
  labels: { singular: "Suggestion", plural: "Suggestions" },
  admin: {
    group: "Content",
    defaultColumns: ["article", "reasons", "status", "waitingOn", "suggestedBy", "createdAt"],
    listSearchableFields: ["note"],
    description:
      "What articles could use. Editors make suggestions on any article from its own page; writers answer the ones on theirs, and can ask for help.",
  },
  // The status enum sorts in the order its options are listed, so open suggestions come first.
  defaultSort: ["status", "-createdAt"],
  access: {
    create: canRaiseSuggestion,
    read: canReadSuggestions,
    update: canManageSuggestions,
    delete: canManageSuggestions,
  },
  endpoints: [messagesEndpoint],
  fields: [
    {
      name: "article",
      type: "relationship",
      relationTo: "articles",
      required: true,
      index: true,
      access: { update: setByHooks },
    },
    {
      name: "reasons",
      type: "select",
      hasMany: true,
      required: true,
      options: SUGGESTION_REASONS,
    },
    { name: "note", type: "textarea", maxLength: SUGGESTION_TEXT_MAX },
    {
      name: "messages",
      type: "array",
      labels: { singular: "Message", plural: "Messages" },
      access: { create: setByHooks, update: setByHooks },
      admin: {
        readOnly: true,
        condition: (data) => Boolean(data?.messages?.length),
        description: "What its writers and the editors have said since, oldest first.",
        components: {
          RowLabel: rowLabel("Message", [
            {
              path: "kind",
              options: Object.fromEntries(MESSAGE_KINDS.map(({ value, label }) => [value, label])),
            },
            { path: "body" },
          ]),
        },
      },
      fields: [
        {
          name: "kind",
          type: "select",
          required: true,
          options: MESSAGE_KINDS,
        },
        { name: "body", type: "textarea", maxLength: SUGGESTION_TEXT_MAX },
        { name: "by", type: "relationship", relationTo: "users" },
        { name: "at", type: "date", required: true },
      ],
    },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "open",
      index: true,
      options: [
        { value: "open", label: "Open" },
        { value: "fixed", label: "Fixed" },
      ],
      admin: { position: "sidebar" },
    },
    {
      name: "suggestedBy",
      label: "Suggested by",
      type: "relationship",
      relationTo: "users",
      access: { create: setByHooks, update: setByHooks },
      admin: { position: "sidebar", readOnly: true },
    },
    {
      name: "waitingOn",
      type: "select",
      required: true,
      defaultValue: "writers",
      options: [
        { value: "writers", label: "Its writers" },
        { value: "editor", label: "An editor" },
      ],
      access: { create: setByHooks, update: setByHooks },
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => data?.status === "open",
      },
    },
    {
      name: "fixedBy",
      type: "relationship",
      relationTo: "users",
      access: { create: setByHooks, update: setByHooks },
      admin: { position: "sidebar", readOnly: true },
    },
    {
      name: "fixedAt",
      type: "date",
      access: { create: setByHooks, update: setByHooks },
      admin: { position: "sidebar", readOnly: true },
    },
  ],
  hooks: {
    beforeChange: [trackSuggestionStatus],
    afterChange: [notifyOfSuggestion],
    afterDelete: [clearSuggestionNotices],
  },
}
