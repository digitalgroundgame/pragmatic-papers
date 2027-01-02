/**
 * Checks that a `feat` pull request updates a help doc (.github/workflows/pr-title.yml),
 * run under plain Node 24 (no install needed) with `gh` signed in:
 *
 *   PR_TITLE="feat: ..." PR_BODY="..." PR_NUMBER=12 GITHUB_REPOSITORY=owner/repo node scripts/pr-docs.ts
 *
 * A feature nobody would notice yet says so in its description instead:
 * `Docs: none, <reason>`. src/plugins/docs/AGENTS.md has the rule.
 */

import { execFileSync } from "node:child_process"

import { isMain } from "./is-main.ts"
import { commitType } from "./release-train.ts"

const DOC_RE = /^src\/docs\/.+\.md$/

/**
 * A comment, which hides what's in it (to the end, when it's never closed), or the line that says
 * why no doc changes. The reason has to start with a letter, so `<reason>` left as it is doesn't count.
 */
const COMMENT_OR_NO_DOCS_RE =
  /<!--[\s\S]*?(?:-->|(?![\s\S]))|^[ \t]*(?:[-*][ \t]+)?(?:\*\*)?Docs:(?:\*\*)?[ \t]*none\b[^\p{L}\n<]*\p{L}/gimu

/** Whether the description says why no doc changes, outside the template's comments. */
export function saysWhyNoDocs(body: string): boolean {
  return [...body.matchAll(COMMENT_OR_NO_DOCS_RE)].some(([match]) => !match.startsWith("<!--"))
}

export interface PullRequest {
  title: string
  body: string
  /** The paths it adds or changes, read only when they matter. */
  files: () => string[]
}

export function main(pr: PullRequest, log: (message: string) => void): number {
  if (commitType(pr.title)?.type !== "feat") {
    log("Not a feat; no help doc needed.")
    return 0
  }
  if (saysWhyNoDocs(pr.body)) {
    log("The description says why no help doc changes.")
    return 0
  }
  if (pr.files().some((file) => DOC_RE.test(file))) {
    log("A help doc changes with the feature.")
    return 0
  }
  log("::error title=Help docs::This feat changes no help doc in src/docs/.")
  log(
    "Update the feature's doc (src/plugins/docs/AGENTS.md says how). If nobody would notice the change yet, add a line to the description that starts with this instead: Docs: none, <reason>. This check runs again on either.",
  )
  return 1
}

if (isMain(import.meta.url)) {
  const { PR_TITLE = "", PR_BODY = "", PR_NUMBER, GITHUB_REPOSITORY } = process.env
  const files = () =>
    execFileSync(
      "gh",
      [
        "api",
        "--paginate",
        `repos/${GITHUB_REPOSITORY}/pulls/${PR_NUMBER}/files?per_page=100`,
        "--jq",
        '.[] | select(.status != "removed") | .filename',
      ],
      { encoding: "utf8" },
    ).split("\n")
  process.exitCode = main({ title: PR_TITLE, body: PR_BODY, files }, (message) =>
    process.stdout.write(`${message}\n`),
  )
}
