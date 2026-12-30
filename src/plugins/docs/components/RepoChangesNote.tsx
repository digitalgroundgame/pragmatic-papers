import { Button } from "@payloadcms/ui/elements/Button"

import { formatLongDate } from "@/utilities/formatDate"

import { DocDiff } from "./DocDiff"

import "./RepoChangesNote.css"

export interface RepoChangesNoteProps {
  /** When a deploy first found the repo's copy had changed (ISO). */
  since: string
  /** The changed lines of the repo's Markdown, as `diffDocSource` writes them. */
  diff: string
  busy?: boolean
  error?: string | null
  onDismiss: () => void
}

/**
 * Beside a doc someone took over: what the repo has changed in its own copy since, for them to
 * work in by hand. Readers keep seeing the doc as it is.
 */
export function RepoChangesNote({
  since,
  diff,
  busy = false,
  error,
  onDismiss,
}: RepoChangesNoteProps): React.ReactNode {
  return (
    <section className="repo-changes" aria-labelledby="repo-changes-title">
      <h3 id="repo-changes-title" className="repo-changes__title">
        Repo updates
      </h3>
      <p className="repo-changes__text">
        The repo&apos;s copy of this doc has changed since it was taken over (first seen{" "}
        {formatLongDate(since)}). Work in what you want, then dismiss these.
      </p>
      <DocDiff diff={diff} />
      <Button buttonStyle="secondary" size="small" disabled={busy} onClick={onDismiss}>
        {busy ? "Dismissing…" : "Dismiss"}
      </Button>
      {error && (
        <p role="alert" className="repo-changes__error">
          {error}
        </p>
      )}
    </section>
  )
}
