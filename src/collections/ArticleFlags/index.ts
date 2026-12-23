import type { CollectionConfig, FieldAccess } from "payload"

import { canManageArticleFlags, canReadArticleFlags } from "./access"
import { clearFlagNotices, notifyOfFlag } from "./hooks/notifyOfFlag"
import { trackFlagStatus } from "./hooks/trackFlagStatus"
import { ARTICLE_FLAGS_SLUG, FLAG_REASONS } from "./reasons"

const setByHooks: FieldAccess = () => false

/**
 * An editor's note to an article's writers and the other editors that it needs work, and why.
 * A collection rather than article
 * fields, because anyone can read a published article's fields through the API, and changing
 * one on a live article is a live edit.
 */
export const ArticleFlags: CollectionConfig = {
  slug: ARTICLE_FLAGS_SLUG,
  labels: { singular: "Flag", plural: "Flags" },
  admin: {
    group: "Content",
    defaultColumns: ["article", "reasons", "status", "flaggedBy", "createdAt"],
    listSearchableFields: ["note"],
    description:
      "Articles an editor flagged as needing work. Editors flag one from its own page; writers see the flags on theirs.",
  },
  // The status enum sorts in the order its options are listed, so open flags come first.
  defaultSort: ["status", "-createdAt"],
  access: {
    create: canManageArticleFlags,
    read: canReadArticleFlags,
    update: canManageArticleFlags,
    delete: canManageArticleFlags,
  },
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
