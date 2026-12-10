/**
 * Checks a pull request's title (.github/workflows/pr-title.yml), run under
 * plain Node 24 (no install needed):
 *
 *   PR_TITLE="fix(feed): escape titles" node scripts/pr-title.ts
 *
 * The merge queue squashes a PR into dev under its title, and the release
 * train reads those subjects to pick the next version (`!` major, `feat`
 * minor, anything else a patch) and to sort the release notes. A title it
 * can't read lands as a patch under "Other changes", whatever the PR did.
 */
import { pathToFileURL } from "node:url"

import { candidateVersion, commitType } from "./release-train.ts"

export const TYPES = [
  "feat",
  "fix",
  "chore",
  "docs",
  "refactor",
  "test",
  "ci",
  "perf",
  "build",
  "style",
  "revert",
  "task",
] as const

/** A hotfix's back-merge (scripts/hotfix.ts), which lands as a merge commit. */
const BACK_MERGE_RE = /^Back-merge v\d+\.\d+\.\d+ into dev$/

/** The title GitHub's Revert button gives a PR, which the train reads as a revert. */
const REVERT_BUTTON_RE = /^Revert ".+"$/

const DESCRIPTION_RE = /^[^:]+:\s+\S/

/** What's wrong with the title, or undefined when the release train can read it. */
export function titleProblem(title: string): string | undefined {
  if (candidateVersion(title) || BACK_MERGE_RE.test(title) || REVERT_BUTTON_RE.test(title)) {
    return undefined
  }
  const parsed = commitType(title)
  if (!parsed) {
    return `it doesn't start with a type and a colon, like "fix: ..." or "feat(comments): ..."`
  }
  if (!(TYPES as readonly string[]).includes(parsed.type)) {
    return `"${parsed.type}" isn't one of the types: ${TYPES.join(", ")}`
  }
  if (!DESCRIPTION_RE.test(title)) return "it has nothing after the colon"
  return undefined
}

export function main(title: string | undefined, log: (message: string) => void): number {
  if (!title) {
    log("Usage: PR_TITLE=<title> node scripts/pr-title.ts")
    return 1
  }
  const problem = titleProblem(title)
  if (!problem) {
    log(`"${title}" reads as a conventional commit.`)
    return 0
  }
  log(`::error title=PR title::"${title}" can't be read by the release train: ${problem}.`)
  log(
    "The merge queue squashes the PR under its title, and the release train picks the next version from it. Edit the title; this check runs again.",
  )
  return 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.env.PR_TITLE, (message) => process.stdout.write(`${message}\n`))
}
