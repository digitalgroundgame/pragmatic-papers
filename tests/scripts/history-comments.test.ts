import { RuleTester } from "eslint"
import { describe, expect, it } from "vitest"

import { historyFindings, localRules } from "../../lint-rules/history-comments.mjs"

const kinds = (text: string) => historyFindings(text).map((finding) => finding.kind)

describe("historyFindings", () => {
  it("flags what the code used to do", () => {
    expect(kinds("// It used to fold to nothing.")).toEqual(["used-to"])
    expect(kinds("// Which used to race on a double-click.")).toEqual(["used-to"])
    expect(kinds("/** Every retry used to\n * hit the same error. */")).toEqual(["used-to"])
  })

  it("leaves what something is used for", () => {
    expect(kinds("/** Used to purge the edge cache. */")).toEqual([])
    expect(kinds("// Capture the value at mount — used to skip recalculation")).toEqual([])
    expect(kinds("// The key is used to find the row.")).toEqual([])
    expect(kinds("// the same computation the helper used to build that URL")).toEqual([])
    expect(kinds("// the same computation `childKeys` used to build that URL")).toEqual([])
    expect(kinds("// the secret used to sign the cookie")).toEqual([])
    expect(kinds("// the date used to sort articles")).toEqual([])
  })

  it("flags formerly and previously", () => {
    expect(kinds("// Formerly the Settings global.")).toEqual(["previous-state"])
    expect(kinds("// Previously this ran on every read.")).toEqual(["previous-state"])
  })

  it("flags issue and PR numbers", () => {
    expect(kinds("// #1046: the RSS feeds moved.")).toEqual(["issue-number"])
    expect(kinds("// Added in #970.")).toEqual(["issue-number"])
    expect(kinds("// would publish localhost links (#1090).")).toEqual(["issue-number"])
  })

  it("allows an open issue that says what to remove when it closes", () => {
    expect(kinds("/** Delete these fields when #1307 closes. */")).toEqual([])
    expect(kinds("// Tracked in #934.")).toEqual([])
    expect(kinds("// The field never needs to be there (tracked in #905).")).toEqual([])
  })

  it("doesn't let a history pointer through as an issue pointer", () => {
    expect(kinds("// Fixed in issue #970.")).toEqual(["issue-number"])
  })

  it("leaves upstream references, URLs, code spans and colors", () => {
    expect(kinds("// (getsentry/sentry-javascript#3440)")).toEqual([])
    expect(kinds("// https://github.com/vercel/next.js/issues/12345#issuecomment-1")).toEqual([])
    expect(kinds("// A line such as `Closes #743` links the issue.")).toEqual([])
    expect(kinds("// The brand orange, #ff401a, and &#8217;")).toEqual([])
  })

  it("reports where in the comment each finding is", () => {
    expect(historyFindings("// see #123 and #456")).toEqual([
      { kind: "issue-number", index: 7, text: "#123" },
      { kind: "issue-number", index: 16, text: "#456" },
    ])
  })
})

describe("local/no-history-comments", () => {
  const tester = new RuleTester()

  it("reports each finding at its place in the file", () => {
    tester.run("no-history-comments", localRules.rules["no-history-comments"], {
      valid: [
        "// Resolves the names in one batched query.\nconst a = 1",
        "/** Used to gate the signup form. */\nexport const b = 2",
      ],
      invalid: [
        {
          code: "const a = 1\n// This used to run twice (#123).\nconst b = 2",
          errors: [
            { messageId: "used-to", line: 2, column: 4, endColumn: 16 },
            { messageId: "issue-number", line: 2, column: 28, endColumn: 32 },
          ],
        },
      ],
    })
  })
})
