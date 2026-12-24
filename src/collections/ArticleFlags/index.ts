import type { CollectionConfig, FieldAccess } from "payload"

import { canManageArticleFlags, canRaiseArticleFlag, canReadArticleFlags } from "./access"
import { readyEndpoint } from "./endpoints/ready"
import { clearFlagNotices, notifyOfFlag } from "./hooks/notifyOfFlag"
import { trackFlagStatus } from "./hooks/trackFlagStatus"
import { ARTICLE_FLAGS_SLUG, FLAG_REASONS } from "./reasons"

const setByHooks: FieldAccess = () => false

/**
 * What an article needs, said by an editor or by a writer asking for help, and its writers'
 * answer once they've worked on it. A collection rather than article fields, because anyone can
 * read a published article's fields through the API, and changing one on a live article is a
 * live edit.
 */
export const ArticleFlags: CollectionConfig = {
  slug: ARTICLE_FLAGS_SLUG,
  labels: { singular: "Flag", plural: "Flags" },
  admin: {
    group: "Content",
    defaultColumns: ["article", "reasons", "status", "readyAt", "flaggedBy", "createdAt"],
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
  endpoints: [readyEndpoint],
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
    { name: "note", type: "textarea", maxLength: 500 },
    {
      name: "reply",
      type: "textarea",
      maxLength: 500,
      access: { create: setByHooks, update: setByHooks },
      admin: {
        readOnly: true,
        condition: (data) => Boolean(data?.reply),
        description: "What its writer said when they called it ready for another look.",
      },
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
      name: "readyAt",
      type: "date",
      label: "Ready for another look",
      access: { create: setByHooks, update: setByHooks },
      admin: { position: "sidebar", readOnly: true },
    },
    {
      name: "readyBy",
      type: "relationship",
      relationTo: "users",
      label: "Called ready by",
      access: { create: setByHooks, update: setByHooks },
      admin: { position: "sidebar", readOnly: true },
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
