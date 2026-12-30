import { type Volume } from "@/payload-types"
import { type CollectionBeforeChangeHook } from "payload"

import { defaultVolumeMetaTitle, isDefaultVolumeMetaTitle, isSpecialEdition } from "../volumeTitle"

/**
 * Fills an empty SEO title with the default, and keeps a stored default in step with the
 * volume's number and title: a default written for the title before a rename is the site's,
 * not an editor's, so it's replaced. An SEO title an editor wrote is kept.
 */
export const setDefaultSeoTitle: CollectionBeforeChangeHook<Volume> = ({ data, originalDoc }) => {
  if (data.meta && (data.volumeNumber || isSpecialEdition(data.slug))) {
    const stored = data.meta.title?.trim()
    const isDefault = (volume?: Partial<Volume>) =>
      volume != null && isDefaultVolumeMetaTitle(stored!, volume)
    if (!stored || isDefault(data) || isDefault(originalDoc)) {
      data.meta.title = defaultVolumeMetaTitle(data)
    }
  }
  return data
}
