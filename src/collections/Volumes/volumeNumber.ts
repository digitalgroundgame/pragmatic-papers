import type { Condition, FieldHook, NumberFieldSingleValidation } from "payload"

import { isSpecialEdition } from "./volumeTitle"

/** A numbered volume needs its number; a special edition (see `isSpecialEdition`) has none. */
export const validateVolumeNumber: NumberFieldSingleValidation = (value, { siblingData }) => {
  const slug = (siblingData as { slug?: string | null } | undefined)?.slug
  if (isSpecialEdition(slug)) return true
  return typeof value === "number"
    ? true
    : "A volume needs a number, unless it's a special edition."
}

/** Clears the number of a special edition, so it never takes one from the numbered volumes. */
export const clearSpecialEditionNumber: FieldHook = ({ siblingData, value }) =>
  isSpecialEdition((siblingData as { slug?: string | null }).slug) ? null : value

/** The number field shows only on numbered volumes. */
export const showVolumeNumber: Condition = (_, siblingData) =>
  !isSpecialEdition((siblingData as { slug?: string | null } | undefined)?.slug)
