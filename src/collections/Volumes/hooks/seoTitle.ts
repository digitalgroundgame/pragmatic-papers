import { type Volume } from "@/payload-types"
import { type CollectionBeforeChangeHook } from "payload"

import { defaultVolumeMetaTitle, isDefaultVolumeMetaTitle } from "../volumeTitle"

/**
 * Fills an empty SEO title with the default, and keeps a stored default in step with the
 * volume's number and title: a default written for the title before a rename is the site's,
 * not an editor's, so it's replaced. An SEO title an editor wrote is kept.
 */
export const setDefaultSeoTitle: CollectionBeforeChangeHook<Volume> = ({ data, originalDoc }) => {
  if (data.meta && data.volumeNumber) {
    const stored = data.meta.title?.trim()
    if (!stored || isDefaultVolumeMetaTitle(stored, originalDoc ?? data)) {
      data.meta.title = defaultVolumeMetaTitle(data)
    }
  }
  return data
}
