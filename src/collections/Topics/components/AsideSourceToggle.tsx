"use client"

import { useField, useForm } from "@payloadcms/ui"

import { Button } from "@/components/ui/button"

export interface InheritedPanel {
  source: string
  title: string | null
  /** What the admin calls it. */
  name: string
}

/**
 * Says where a topic's panels come from, and switches it: Customize starts the topic's own
 * panels from the inherited ones; Revert goes back to the Topics page's (and the save drops the
 * topic's own).
 */
export function AsideSourceToggle({
  panels,
  from,
  pageHref,
}: {
  panels: InheritedPanel[]
  /** The published Topics page's template, or the code's defaults until it's published. */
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

  const topicsPage = pageHref ? (
    <a href={pageHref} className="underline underline-offset-4">
      Topics page
    </a>
  ) : (
    "Topics page"
  )

  if (custom) {
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-sm border p-4">
        <p className="m-0 text-sm">
          This topic has its own panels. Without them it would show the {topicsPage}&apos;s.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={revert}>
          Use the Topics page&apos;s panels
        </Button>
      </div>
    )
  }

  return (
    <div className="mb-6 space-y-3 rounded-sm border p-4">
      <p className="m-0 text-sm">
        {from === "page" ? (
          <>This topic shows the panels on the {topicsPage}&apos;s Template tab</>
        ) : (
          <>Until the {topicsPage} is published, this topic shows the usual panels</>
        )}
        {panels.length ? ":" : ", which has none."}
      </p>
      {panels.length > 0 && (
        <ol className="text-muted-foreground m-0 list-decimal space-y-1 ps-5 text-sm">
          {panels.map((panel, i) => (
            <li key={i}>{panel.name}</li>
          ))}
        </ol>
      )}
      <Button type="button" variant="outline" size="sm" onClick={customize}>
        Customize this topic&apos;s panels
      </Button>
    </div>
  )
}
