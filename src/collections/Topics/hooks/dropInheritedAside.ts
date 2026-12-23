import type { CollectionBeforeChangeHook } from "payload"

import type { Topic } from "@/payload-types"

/** A topic that goes back to the Topics page's panels drops its own. */
export const dropInheritedAside: CollectionBeforeChangeHook<Topic> = ({ data }) =>
  data.customAside === false ? { ...data, aside: [] } : data
