import { createDataloaderCacheKey, type PayloadRequest, type ServerComponentProps } from "payload"

import { isRecord } from "@/utilities/isRecord"

import { type SlotDescriptionsMap, SlotRowLabelText, type SlotStory } from "./SlotRowLabelText"

/** Every slot in the same render shares one query per collection, through the request's loader. */
async function loadStory(req: PayloadRequest, slot: unknown): Promise<SlotStory | undefined> {
  const story = isRecord(slot) ? slot.collection : undefined
  if (!isRecord(story)) return undefined
  const { relationTo, value: id } = story
  if ((relationTo !== "articles" && relationTo !== "volumes") || typeof id !== "number") {
    return undefined
  }
  const doc: unknown = await req.payloadDataLoader.load(
    createDataloaderCacheKey({
      collectionSlug: relationTo,
      currentDepth: 0,
      depth: 0,
      docID: id,
      draft: true,
      fallbackLocale: req.fallbackLocale!,
      locale: req.locale!,
      overrideAccess: false,
      select: { title: true },
      showHiddenFields: false,
      transactionID: req.transactionID!,
    }),
  )
  return { relationTo, id, title: isRecord(doc) && typeof doc.title === "string" ? doc.title : "" }
}

type SlotRowLabelProps = Pick<ServerComponentProps, "req" | "siblingData"> & {
  slotDescriptions: SlotDescriptionsMap
  /** The block's path. */
  parentPath: string
  /** Counted from one. */
  rowNumber: number
}

/** Renders on the server, in the response that loads the form, so a title costs no request. */
export async function SlotRowLabel({
  req,
  siblingData,
  slotDescriptions,
  parentPath,
  rowNumber,
}: SlotRowLabelProps): Promise<React.ReactNode> {
  const slots: unknown = siblingData?.slots
  const story = await loadStory(req, Array.isArray(slots) ? slots[rowNumber - 1] : undefined)
  return (
    <SlotRowLabelText slotDescriptions={slotDescriptions} parentPath={parentPath} story={story} />
  )
}
