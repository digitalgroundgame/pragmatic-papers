/**
 * The shape of a "Docs to write" list: the GitHub issue `scripts/docs-to-write.ts` keeps
 * (features merged after a release candidate that need a help doc), which the bell reads and
 * the release PR links to. The one place its label, title and markers are spelled.
 *
 * Plain TypeScript with no imports: the script imports it under plain Node, from a sparse
 * checkout, as `../src/plugins/docs/docsToWriteList.ts`.
 */

export const DOCS_TO_WRITE_LABELS = { list: "docs to write", skip: "no docs" }

export const ITEMS_START = "<!-- docs-to-write:items -->"
export const ITEMS_END = "<!-- /docs-to-write:items -->"

const AFTER_PREFIX = "<!-- docs-to-write:after="

/** Names the candidate a list's features came after; every list carries one in its body. */
export const afterMarker = (version: string): string => `${AFTER_PREFIX}${version} -->`

/** Whether an issue's body is a list's, rather than another issue someone gave the label. */
export const isDocsToWriteList = (body: string): boolean => body.includes(AFTER_PREFIX)

/** A list's title while features are still being merged into it. */
export const listTitle = (after: string): string => `Docs to write: features merged after v${after}`

/** A list's title once the candidate that holds its features is cut. */
export const releaseTitle = (version: string): string => `Docs to write for v${version}`

/** Matches PR `pr`'s item, ticked or not. */
export const itemPattern = (pr: number, flags = ""): RegExp =>
  new RegExp(`^- \\[[ xX]\\] #${pr}(?!\\d)`, flags)

/** The PR numbers on a list nobody has ticked off yet. */
export function unwritten(body: string): number[] {
  const start = body.indexOf(ITEMS_START)
  const end = body.indexOf(ITEMS_END)
  if (start < 0 || end < start) return []
  return [...body.slice(start, end).matchAll(/^- \[ \] #(\d+)/gm)].map(([, pr]) => Number(pr))
}
