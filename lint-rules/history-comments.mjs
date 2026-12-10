/* eslint-disable @typescript-eslint/explicit-module-boundary-types */
// Comments describe the code as it is now (AGENTS.md, "Issue and PR numbers in comments"):
// why and when it changed is what `git log` and `git blame` are for. This finds the
// phrasing that tells a comment's history instead, for the `local/no-history-comments`
// lint rule and the comment report (scripts/comment-density.ts).

/**
 * @typedef {"used-to" | "previous-state" | "issue-number"} HistoryKind
 * @typedef {{ kind: HistoryKind, index: number, text: string }} HistoryFinding
 */

// `used to` telling what the code did before. Most nouns before it read as passive (`the
// secret used to sign the cookie`), so it's flagged only after a word that can't be the
// thing something is used for: a pronoun, or a quantifier like `every`. "The rail used to
// fold" passes; a lint rule that cries wolf costs more than one that misses some.
const USED_TO =
  /\b(?:it|this|that|which|we|they|there|everything|nothing|every \w+|each \w+)\s+used to\b/gi
const FORMERLY = /\b(?:formerly|previously)\b/gi
// An issue or PR number, not one in a URL, an `owner/repo#123` upstream reference or an
// HTML entity. A color holding a letter or six digits is left alone; an all-digit short one
// (`#333`) reads as an issue number, so write it in a code span.
const ISSUE_NUMBER = /(?<![\w/&#-])#\d{2,5}\b/g
// The pointer AGENTS.md allows: an open issue tracking a known gap, which says what to
// remove when it closes (`Delete this when #1307 closes`, `Tracked in #934`).
const ALLOWED_ISSUE_BEFORE = /\btracked (?:in|by)\s+$/i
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

const DELETE_FIRST =
  "Delete this comment, or the part of it that tells history: that belongs in the commit message. Rewrite only if a reason the code is this way today is left, and only that reason."

/** @type {Record<HistoryKind, string>} */
const MESSAGES = {
  "used-to": DELETE_FIRST,
  "previous-state": DELETE_FIRST,
  "issue-number":
    'Delete the issue or PR number, and the comment if the number was its point. Keep one only for an open issue tracking a gap, saying what to remove when it closes ("when #123 closes").',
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
