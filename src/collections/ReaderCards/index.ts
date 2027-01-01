import type { CollectionConfig } from "payload"

const nobody = (): boolean => false

/** The card each reader designed. Written only by `/api/card/mine`, one row per person. */
export const ReaderCards: CollectionConfig = {
  slug: "reader-cards",
  labels: { singular: "Reader's card", plural: "Readers' cards" },
  admin: { hidden: true },
  access: { read: nobody, create: nobody, update: nobody, delete: nobody },
  fields: [
    { name: "user", type: "relationship", relationTo: "users", required: true, unique: true },
    // The pieces by key, which never changes, rather than by relationship: a piece that's taken
    // down and published again is back on the cards that had it.
    { name: "design", type: "json", required: true },
  ],
}
