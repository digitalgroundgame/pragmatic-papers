"use client"
import { RowLabelText } from "@/fields/rowLabel/RowLabel"
import { readRow } from "@/fields/rowLabel/readRow"
import { isRecord } from "@/utilities/isRecord"
import { useForm, useFormFields, useRowLabel } from "@payloadcms/ui"
import { useEffect, useEffectEvent } from "react"

export type SlotDescriptionsMap = Record<string, string[]>

export interface SlotStory {
  relationTo: "articles" | "volumes"
  id: number
  title: string
}

interface SlotRowLabelTextProps {
  slotDescriptions: SlotDescriptionsMap
  parentPath: string
  /** The story the slot held when the server drew this label. */
  story?: SlotStory
}

function pickedStory(slot: unknown): Record<string, unknown> | undefined {
  const picked = isRecord(slot) ? slot.collection : undefined
  return isRecord(picked) && picked.value ? picked : undefined
}

/** The story's title, unless the slot holds another one by now. */
const titleOf = (
  picked: Record<string, unknown> | undefined,
  story: SlotStory | undefined,
): string | undefined =>
  picked && picked.value === story?.id && picked.relationTo === story?.relationTo
    ? story?.title
    : undefined

/**
 * Payload draws a row's label on the server once, then asks for the form's state again after every
 * edit. Forgetting that the row was drawn makes that next answer bring a new label.
 */
function useRedrawLabel(stale: boolean): void {
  const { dispatchFields, getField } = useForm()
  const { path } = useRowLabel()
  const redraw = useEffectEvent(() => {
    const split = path.lastIndexOf(".")
    const arrayPath = path.slice(0, split)
    const index = Number(path.slice(split + 1))
    const rows = getField(arrayPath)?.rows
    if (!rows?.[index]?.lastRenderedPath) return
    dispatchFields({
      type: "UPDATE",
      path: arrayPath,
      rows: rows.map((row, i) => (i === index ? { ...row, lastRenderedPath: undefined } : row)),
    })
  })
  useEffect(() => {
    if (stale) redraw()
  }, [stale])
}

export const SlotRowLabelText: React.FC<SlotRowLabelTextProps> = ({
  slotDescriptions,
  parentPath,
  story,
}) => {
  const { data, rowNumber = 0 } = useRowLabel()
  const layout = useFormFields(
    ([fields]) => fields[`${parentPath}.layout`]?.value as string | undefined,
  )
  const picked = pickedStory(data)
  const title = titleOf(picked, story)
  useRedrawLabel(picked !== undefined && title === undefined)

  const descriptions = layout ? slotDescriptions[layout] : undefined
  const [override] = readRow(data, [{ path: "overrideTitle" }])
  return (
    <RowLabelText name={descriptions?.[rowNumber] ?? `Slot ${rowNumber + 1}`}>
      {override ?? title}
    </RowLabelText>
  )
}
