"use client"
import { DocTitle, RowLabelText } from "@/fields/rowLabel/RowLabel"
import { readRow } from "@/fields/rowLabel/readRow"
import { useFormFields, useRowLabel } from "@payloadcms/ui"

type SlotDescriptionsMap = Record<string, string[]>

interface SlotRowLabelProps {
  slotDescriptions: SlotDescriptionsMap
  parentPath: string
}

export const SlotRowLabel: React.FC<SlotRowLabelProps> = ({ slotDescriptions, parentPath }) => {
  const { data, rowNumber = 0 } = useRowLabel()
  const layout = useFormFields(
    ([fields]) => fields[`${parentPath}.layout`]?.value as string | undefined,
  )

  const descriptions = layout ? slotDescriptions[layout] : undefined
  const [story] = readRow(data, [{ path: ["overrideTitle", "collection"] }])

  return (
    <RowLabelText name={descriptions?.[rowNumber] ?? `Slot ${rowNumber + 1}`}>
      {typeof story === "object" ? <DocTitle doc={story} /> : story}
    </RowLabelText>
  )
}
