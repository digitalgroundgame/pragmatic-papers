import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { changedArgs, reportBugUrl } from "../reportBug"

const report = {
  title: "Components/Account/Card designs",
  name: "Try Your Own",
  link: "https://storybook.test/?path=/story/card&args=paper:kraft",
  width: 390,
  changed: [],
  commit: "abc1234",
  userAgent: "Firefox",
}
const fieldsOf = (url: string) => Object.fromEntries(new URL(url).searchParams)

describe("changedArgs", () => {
  it("is null when the settings are the story's own", () => {
    expect(
      changedArgs({ paper: "cream", wear: ["dirt"] }, { paper: "cream", wear: ["dirt"] }),
    ).toBe(null)
  })

  it("writes only what changed, the way Storybook reads it from a link", () => {
    expect(
      changedArgs({ paper: "cream", folds: false, x: 0 }, { paper: "kraft", folds: true, x: 0 }),
    ).toEqual({ param: "paper:kraft;folds:!true", leftOut: [] })
  })

  it("keeps the settings Storybook refuses to put in a link", () => {
    expect(changedArgs({ name: "Morgan", x: 0 }, { name: "Pat O'Brien", x: 5 })).toEqual({
      param: "x:5",
      leftOut: [`name: "Pat O'Brien"`],
    })
  })
})

describe("reportBugUrl", () => {
  it("fills in fields the bug form has", () => {
    const form = readFileSync(
      path.resolve(__dirname, "../../../.github/ISSUE_TEMPLATE/bug.yml"),
      "utf8",
    )
    const { template, title, ...fields } = fieldsOf(reportBugUrl(report))
    expect(template).toBe("bug.yml")
    expect(title).toBe("Storybook: Card designs, Try Your Own")
    expect(Object.keys(fields)).toEqual(["url", "steps", "browser"])
    for (const id of Object.keys(fields)) expect(form).toMatch(new RegExp(`^ +id: ${id}$`, "m"))
  })

  it("says how wide the page was, and which build", () => {
    const { url, steps } = fieldsOf(reportBugUrl(report))
    expect(url).toBe(report.link)
    expect(steps).toContain("390px wide")
    expect(steps).toContain("abc1234")
  })

  it("links each changed story of a docs page, but not the open story twice", () => {
    const changed = [
      { name: "Try Your Own", link: report.link, leftOut: [`name: "O'Brien"`] },
      { name: "Telegram", link: "https://storybook.test/?path=/story/telegram", leftOut: [] },
    ]
    const { steps } = fieldsOf(reportBugUrl({ ...report, changed }))
    expect(steps).not.toContain(report.link)
    expect(steps).toContain(`Also set on Try Your Own: \`name: "O'Brien"\``)
    expect(steps).toContain(
      "- Telegram, as it was set: https://storybook.test/?path=/story/telegram",
    )
  })
})
