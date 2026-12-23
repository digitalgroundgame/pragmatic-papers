import { Button } from "@/components/ui/button"

export interface InheritedPanel {
  source: string
  title: string | null
  /** What the admin calls it. */
  name: string
}

export interface AsideSourceNoteProps {
  /** Whether the topic has its own panels. */
  custom: boolean
  /** The panels it shows while it inherits. */
  panels: InheritedPanel[]
  /** The published Topics page's template, or the code's defaults until it's published. */
  from: "page" | "defaults"
  /** The Topics page in the admin, once it exists. */
  pageHref: string | null
  onCustomize: () => void
  onRevert: () => void
}

/** Where a topic's panels come from, with the button that switches. */
export function AsideSourceNote({
  custom,
  panels,
  from,
  pageHref,
  onCustomize,
  onRevert,
}: AsideSourceNoteProps): React.ReactNode {
  const topicsPage = pageHref ? (
    <a href={pageHref} className="underline underline-offset-4">
      Topics page
    </a>
  ) : (
    "Topics page"
  )

  if (custom) {
    return (
      <div className="border-border mb-6 flex flex-wrap items-center justify-between gap-3 rounded-sm border p-4">
        <p className="m-0 text-sm">
          This topic has its own panels. Without them it would show the {topicsPage}&apos;s.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={onRevert}>
          Use the Topics page&apos;s panels
        </Button>
      </div>
    )
  }

  return (
    <div className="border-border mb-6 space-y-3 rounded-sm border p-4">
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
      <Button type="button" variant="outline" size="sm" onClick={onCustomize}>
        Customize this topic&apos;s panels
      </Button>
    </div>
  )
}
