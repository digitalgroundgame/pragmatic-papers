import { Button } from "@/components/ui/button"

export interface TakeOverNoteProps {
  /** Whether the user may take the doc over (editors and up). */
  canTakeOver: boolean
  busy?: boolean
  error?: string | null
  onTakeOver: () => void
}

/** Atop one of Claude's docs in the admin: why it's read-only, and the button that changes that. */
export function TakeOverNote({
  canTakeOver,
  busy = false,
  error,
  onTakeOver,
}: TakeOverNoteProps): React.ReactNode {
  return (
    <div className="border-border mb-6 space-y-3 rounded-sm border p-4">
      <p className="m-0 text-sm font-bold">Written by Claude</p>
      <p className="m-0 text-sm">
        Each release updates this doc from the repo, so it can&apos;t be edited here.{" "}
        {canTakeOver
          ? "Take it over to rewrite it yourself: it becomes yours, and releases stop changing it."
          : "An editor can take it over to rewrite it."}
      </p>
      {canTakeOver && (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onTakeOver}>
          {busy ? "Taking over…" : "Take over"}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-destructive m-0 text-sm">
          {error}
        </p>
      )}
    </div>
  )
}
