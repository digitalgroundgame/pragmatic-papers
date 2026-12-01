/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
// Comments describe the code as it is now (AGENTS.md, "Issue and PR numbers in comments"):
// why and when it changed is what `git log` and `git blame` are for. This finds the
// phrasing that tells a comment's history instead, for the `local/no-history-comments`
// lint rule and the comment report (scripts/comment-density.ts).

/**
 * @typedef {"used-to" | "previous-state" | "issue-number"} HistoryKind
 * @typedef {{ kind: HistoryKind, index: number, text: string }} HistoryFinding
 */

// `used to` telling what the code did before, not what something is used for: lowercase
// (a sentence opening `Used to …` says what a thing is for), and not after a word that
// makes it passive (`is used to`, `the helper used to build`) or after a code span.
const USED_TO =
  /(?<!(?:[—–:;(]|\u0000|\b(?:is|are|be|been|being|was|were|get|gets|got|it's|that's|they're|function|helper|method|hook|query|key|value|regex|pattern|computation|field|option|flag|token|name)\b)\s*)\bused to\b/g
const FORMERLY = /\b(?:formerly|previously)\b/gi
// An issue or PR number, not one in a URL, an `owner/repo#123` upstream reference, an
// HTML entity or a color.
const ISSUE_NUMBER = /(?<![\w/&#-])#\d{2,5}\b/g
// The pointer AGENTS.md allows: an open issue tracking a known gap, which says what to
// remove when it closes (`Delete this when #1307 closes`, `Tracked in #934`).
const ALLOWED_ISSUE_BEFORE = /\b(?:issue|tracked (?:in|by))\s+$/i
const ALLOWED_ISSUE_AFTER = /^\s+(?:closes|is closed|is fixed|lands|ships)\b/i

/**
 * `text` with its inline code spans blanked to NUL and its URLs to spaces, every index kept
 * in place, so neither is read as prose.
 */
function prose(text) {
  return text
    .replace(/`[^`\n]*`/g, (span) => "\u0000".repeat(span.length))
    .replace(/https?:\/\/\S+/g, (url) => " ".repeat(url.length))
}

/**
 * Where a comment's text tells its history rather than describing the code.
 *
 * @param {string} text the comment, delimiters included or not
 * @returns {HistoryFinding[]}
 */
export function historyFindings(text) {
  const plain = prose(text)
  /** @type {HistoryFinding[]} */
  const findings = []
  for (const match of plain.matchAll(USED_TO)) {
    findings.push({ kind: "used-to", index: match.index, text: match[0] })
  }
  for (const match of plain.matchAll(FORMERLY)) {
    findings.push({ kind: "previous-state", index: match.index, text: match[0] })
  }
  for (const match of plain.matchAll(ISSUE_NUMBER)) {
    const before = plain.slice(Math.max(0, match.index - 20), match.index)
    const after = plain.slice(match.index + match[0].length)
    if (ALLOWED_ISSUE_BEFORE.test(before) || ALLOWED_ISSUE_AFTER.test(after)) continue
    findings.push({ kind: "issue-number", index: match.index, text: match[0] })
  }
  return findings.sort((a, z) => a.index - z.index)
}

/** @type {Record<HistoryKind, string>} */
const MESSAGES = {
  "used-to": "Describe what the code does now; what it did before belongs in the commit message.",
  "previous-state":
    "Describe what the code does now; what it was before belongs in the commit message.",
  "issue-number":
    'Leave issue and PR numbers out of comments, unless it\'s an open issue tracking a gap: then say what to remove when it closes ("when #123 closes").',
}

/** @type {import("eslint").Rule.RuleModule} */
const noHistoryComments = {
  meta: {
    type: "suggestion",
    docs: { description: "Comments describe the code as it is now, not how it got there." },
    messages: MESSAGES,
    schema: [],
  },
  create(context) {
    const sourceCode = context.sourceCode
    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          const start = comment.range[0]
          for (const finding of historyFindings(sourceCode.getText(comment))) {
            context.report({
              loc: {
                start: sourceCode.getLocFromIndex(start + finding.index),
                end: sourceCode.getLocFromIndex(start + finding.index + finding.text.length),
              },
              messageId: finding.kind,
            })
          }
        }
      },
    }
  },
}

/** The repo's own lint rules, registered as the `local` plugin in eslint.config.mjs. */
export const localRules = {
  rules: { "no-history-comments": noHistoryComments },
}
