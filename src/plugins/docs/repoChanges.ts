import { structuredPatch } from "diff"
import type { Payload } from "payload"

/** What the repo changed in a doc someone took over, since the copy they took over. */
export interface RepoChanges {
  /** When a deploy first found the repo copy had moved on (ISO). */
  since: string
  /** The changed lines, as `diffDocSource` writes them. */
  diff: string
  /** The repo copy the diff runs to. */
  source: string
}

/**
 * The repo's Markdown for a doc as it was when someone took the doc over, or when they last
 * dismissed its changes, and what the repo has changed since. Kept in Payload's key-value store,
 * so nothing on the doc changes and no version is written.
 */
export interface RepoBaseline {
  source: string
  changes?: RepoChanges | null
}

const baselineKey = (slug: string): string => `doc-source:docs:${slug}`

export const readBaseline = (payload: Payload, slug: string): Promise<RepoBaseline | null> =>
  payload.kv.get<RepoBaseline>(baselineKey(slug))

export const saveBaseline = (
  payload: Payload,
  slug: string,
  baseline: RepoBaseline,
): Promise<void> => payload.kv.set(baselineKey(slug), baseline)

/**
 * The lines that changed between two copies of a doc's Markdown, as a unified diff's hunks
 * (`@@ -3,2 +3,3 @@`, then lines starting with a space, `-` or `+`); empty when nothing did.
 */
export function diffDocSource(from: string, to: string): string {
  const { hunks } = structuredPatch("", "", from, to, "", "", { context: 3 })
  return hunks
    .map(
      (hunk) =>
        `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n${hunk.lines.join("\n")}`,
    )
    .join("\n")
}

export type TrackResult = "baseline" | "same" | "changed"

/**
 * For a doc a person writes whose slug the repo also has: compares the repo copy with the one
 * they took over. A doc with no copy kept (taken over before copies were) starts from this one.
 * A change is kept as one diff from that copy, however many deploys it spans.
 */
export async function trackRepoChanges(
  payload: Payload,
  slug: string,
  source: string,
  now: Date = new Date(),
): Promise<TrackResult> {
  const baseline = await readBaseline(payload, slug)
  if (!baseline) {
    await saveBaseline(payload, slug, { source })
    return "baseline"
  }
  if (baseline.source === source) {
    // The repo went back to the copy they have.
    if (baseline.changes) await saveBaseline(payload, slug, { source })
    return "same"
  }
  if (baseline.changes?.source === source) return "changed"
  await saveBaseline(payload, slug, {
    source: baseline.source,
    changes: {
      since: baseline.changes?.since ?? now.toISOString(),
      diff: diffDocSource(baseline.source, source),
      source,
    },
  })
  return "changed"
}

/**
 * Moves the kept copy up to the repo's, so the changes stop showing: "dismissed", or "none" when
 * there were none. `seen` is the diff the editor was shown; when a deploy has changed it since,
 * nothing moves ("stale"), so changes nobody read aren't dismissed with it.
 */
export async function dismissRepoChanges(
  payload: Payload,
  slug: string,
  seen: string,
): Promise<"dismissed" | "none" | "stale"> {
  const baseline = await readBaseline(payload, slug)
  if (!baseline?.changes) return "none"
  if (baseline.changes.diff !== seen) return "stale"
  await saveBaseline(payload, slug, { source: baseline.changes.source })
  return "dismissed"
}
