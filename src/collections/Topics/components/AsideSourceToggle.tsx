"use client"

import { useField, useForm } from "@payloadcms/ui"

import { AsideSourceNote, type InheritedPanel } from "./AsideSourceNote"

/**
 * The note atop a topic's Aside tab, wired to the form: Customize starts the topic's own panels
 * from the inherited ones; going back empties them (and the save drops them,
 * `dropInheritedAside`).
 */
export function AsideSourceToggle({
  panels,
  from,
  pageHref,
}: {
  panels: InheritedPanel[]
  from: "page" | "defaults"
  pageHref: string | null
}): React.ReactNode {
  const { value: custom, setValue } = useField<boolean>({ path: "customAside" })
  const { addFieldRow, removeFieldRow, getDataByPath } = useForm()

  const customize = (): void => {
    setValue(true)
    panels.forEach((panel, rowIndex) =>
      addFieldRow({
        path: "aside",
        schemaPath: "aside",
        blockType: "panel",
        rowIndex,
        subFieldState: {
          source: { initialValue: panel.source, value: panel.source, valid: true },
          title: { initialValue: panel.title, value: panel.title, valid: true },
        },
      }),
    )
  }

  const revert = (): void => {
    const rows = (getDataByPath("aside") as unknown[] | undefined)?.length ?? 0
    for (let rowIndex = rows - 1; rowIndex >= 0; rowIndex--) {
      removeFieldRow({ path: "aside", rowIndex })
    }
    setValue(false)
  }

  return (
    <AsideSourceNote
      custom={Boolean(custom)}
      panels={panels}
      from={from}
      pageHref={pageHref}
      onCustomize={customize}
      onRevert={revert}
    />
  )
}
