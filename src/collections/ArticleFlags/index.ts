import type { CollectionConfig, FieldAccess } from "payload"

import { canManageArticleFlags, canRaiseArticleFlag, canReadArticleFlags } from "./access"
import { messagesEndpoint } from "./endpoints/messages"
import { clearFlagNotices, notifyOfFlag } from "./hooks/notifyOfFlag"
import { trackFlagStatus } from "./hooks/trackFlagStatus"
import { ARTICLE_FLAGS_SLUG, FLAG_REASONS, FLAG_TEXT_MAX } from "./reasons"

const setByHooks: FieldAccess = () => false

/**
 * What an article needs, said by an editor or by a writer asking for help, and what
 * they've told each other since. A collection rather than article fields, because anyone can
 * read a published article's fields through the API, and changing one on a live article is a
 * live edit.
 */
export const ArticleFlags: CollectionConfig = {
  slug: ARTICLE_FLAGS_SLUG,
  labels: { singular: "Flag", plural: "Flags" },
  admin: {
    group: "Content",
    defaultColumns: ["article", "reasons", "status", "waitingOn", "flaggedBy", "createdAt"],
    listSearchableFields: ["note"],
    description:
      "Articles that need work. Editors flag any article from its own page; writers flag their own to ask for help, and answer the flags on them.",
  },
  // The status enum sorts in the order its options are listed, so open flags come first.
  defaultSort: ["status", "-createdAt"],
  access: {
    create: canRaiseArticleFlag,
    read: canReadArticleFlags,
    update: canManageArticleFlags,
    delete: canManageArticleFlags,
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
      options: FLAG_REASONS,
    },
    { name: "note", type: "textarea", maxLength: FLAG_TEXT_MAX },
    {
      name: "messages",
      type: "array",
      labels: { singular: "Message", plural: "Messages" },
      access: { create: setByHooks, update: setByHooks },
      admin: {
        readOnly: true,
        condition: (data) => Boolean(data?.messages?.length),
        description: "What its writers and the editors have said since, oldest first.",
      },
      fields: [
        {
          name: "kind",
          type: "select",
          required: true,
          options: [
            { value: "ready", label: "Ready for another look" },
            { value: "not-yet", label: "Not yet" },
            { value: "reply", label: "Reply" },
          ],
        },
        { name: "body", type: "textarea", maxLength: FLAG_TEXT_MAX },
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
      name: "flaggedBy",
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
    beforeChange: [trackFlagStatus],
    afterChange: [notifyOfFlag],
    afterDelete: [clearFlagNotices],
  },
}
