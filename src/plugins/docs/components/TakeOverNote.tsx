import { Button } from "@/components/ui/button"

export interface TakeOverNoteProps {
  /** Whether the user may take the doc over (editors and up). */
  canTakeOver: boolean
  /** Whether the repo no longer has the doc, so a release unpublished it. */
  dropped?: boolean
  busy?: boolean
  error?: string | null
  onTakeOver: () => void
}

function noteFor({ canTakeOver, dropped }: { canTakeOver: boolean; dropped: boolean }): string {
  if (dropped) {
    return canTakeOver
      ? "Delete it, or take it over to edit and publish it as your own."
      : "An editor can delete it or take it over."
  }
  return canTakeOver
    ? "Take it over to rewrite it yourself: it becomes yours, and releases stop changing it."
    : "An editor can take it over to rewrite it."
}

/** Atop a synced doc in the admin: why it's read-only, and the button that changes that. */
export function TakeOverNote({
  canTakeOver,
  dropped = false,
  busy = false,
  error,
  onTakeOver,
}: TakeOverNoteProps): React.ReactNode {
  return (
    <div className="border-border mb-6 space-y-3 rounded-sm border p-4">
      <p className="m-0 text-sm font-bold">{dropped ? "Removed from the repo" : "From the repo"}</p>
      <p className="m-0 text-sm">
        {dropped
          ? "A release unpublished this doc because the repo no longer has it. "
          : "Each release updates this doc from the repo, so it can't be edited here. "}
        {noteFor({ canTakeOver, dropped })}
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
