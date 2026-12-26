import type { GlobalConfig } from "payload"

const nobody = (): boolean => false

/**
 * Globals whose settings moved to tabs on Settings. Hidden and read by nothing, but kept one
 * release so the previous deploy's container can still read their tables (expand/contract).
 * Delete this file in the release after, with a migration dropping both tables.
 */
export const retiredSettings: GlobalConfig[] = [
  {
    slug: "comment-settings",
    access: { read: nobody, update: nobody },
    admin: { hidden: true },
    fields: [
      { name: "maxDepth", type: "number", required: true, defaultValue: 5 },
      { name: "violationThreshold", type: "number", required: true, defaultValue: 3 },
      { name: "violationWindowDays", type: "number", required: true, defaultValue: 30 },
      { name: "maxLinks", type: "number", required: true, defaultValue: 2 },
      { name: "blockDuplicates", type: "checkbox", defaultValue: true },
      { name: "requireVerifiedEmail", type: "checkbox", defaultValue: false },
    ],
  },
  {
    slug: "like-settings",
    access: { read: nobody, update: nobody },
    admin: { hidden: true },
    fields: [{ name: "showCounts", type: "checkbox", defaultValue: false }],
  },
]
