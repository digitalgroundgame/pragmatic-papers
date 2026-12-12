import { type Volume } from "@/payload-types"
import { type CollectionBeforeChangeHook } from "payload"

import { defaultVolumeMetaTitle } from "../volumeTitle"

export const setDefaultSeoTitle: CollectionBeforeChangeHook<Volume> = ({ data }) => {
  if (data.meta && data.volumeNumber) {
    data.meta.title = data.meta.title ? data.meta.title : defaultVolumeMetaTitle(data)
  }
  return data
}
