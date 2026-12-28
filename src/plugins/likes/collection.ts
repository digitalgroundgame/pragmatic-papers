import type { CollectionConfig } from "payload"

import { LIKES_SLUG } from "./constants"
import type { ResolvedLikesConfig } from "./types"

const nobody = () => false

/** Written only by the plugin's endpoint, one row per person per document. */
export function likesCollection(config: ResolvedLikesConfig): CollectionConfig {
  return {
    slug: LIKES_SLUG,
    labels: { singular: "Like", plural: "Likes" },
    admin: {
      // Off the sidebar: there's nothing in it to edit.
      group: false,
      defaultColumns: ["user", "article", "likedAt"],
    },
    access: {
      read: config.readers,
      create: nobody,
      update: nobody,
      delete: nobody,
    },
    indexes: [{ fields: ["user", "article"], unique: true }],
    fields: [
      {
        name: "user",
        type: "relationship",
        relationTo: config.usersSlug,
        required: true,
        index: true,
      },
      {
        name: "article",
        type: "relationship",
        relationTo: config.targetSlug,
        required: true,
        index: true,
      },
      {
        name: "likedAt",
        label: "Liked",
        type: "date",
        required: true,
        admin: { date: { pickerAppearance: "dayAndTime" } },
      },
    ],
    timestamps: false,
  }
}
