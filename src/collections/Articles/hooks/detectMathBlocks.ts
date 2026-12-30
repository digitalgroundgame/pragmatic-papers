import { containsMath } from "@/blocks/Math/containsMath"
import type { Article } from "@/payload-types"
import type { CollectionBeforeChangeHook } from "payload"

export const detectMathBlocks: CollectionBeforeChangeHook<Article> = ({ data }) => {
  if (data.content) {
    data.enableMathRendering = containsMath(data.content)
  }

  return data
}
