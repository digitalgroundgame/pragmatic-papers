import { buildArgsParam } from "storybook/internal/router"

const NEW_ISSUE = "https://github.com/digitalgroundgame/pragmatic-papers/issues/new"
/** Keeps the whole address short enough for GitHub to accept. */
const LONGEST_VALUE = 300

export type Args = Record<string, unknown>

/** A story whose settings were changed from the ones it starts with. */
export interface ChangedStory {
  name: string
  /** Reopens the story with the same settings. */
  link: string
  /** Settings Storybook won't put in a link, such as a name with an apostrophe. */
  leftOut: string[]
}

export interface BugReport {
  title: string
  name: string
  link: string
  width: number
  changed: ChangedStory[]
  commit?: string
  userAgent: string
}

/** The settings that differ from the story's own, as the `args` of its link, or null when none do. */
export function changedArgs(
  initialArgs: Args,
  args: Args,
): { param: string; leftOut: string[] } | null {
  const leftOut: string[] = []
  for (const [key, value] of Object.entries(args)) {
    if (JSON.stringify(value) === JSON.stringify(initialArgs[key])) continue
    if (buildArgsParam({ [key]: initialArgs[key] }, { [key]: value })) continue
    leftOut.push(`${key}: ${(JSON.stringify(value) ?? "not set").slice(0, LONGEST_VALUE)}`)
  }
  const param = buildArgsParam(initialArgs, args)
  return param || leftOut.length ? { param, leftOut } : null
}

/** GitHub's bug form (.github/ISSUE_TEMPLATE/bug.yml), its fields filled in by their ids. */
export function reportBugUrl(report: BugReport): string {
  const { title, name, link, width, changed, commit, userAgent } = report
  const settings = changed.flatMap((story) => [
    ...(story.link === link ? [] : [`- ${story.name}, as it was set: ${story.link}`]),
    ...story.leftOut.map((setting) => `- Also set on ${story.name}: \`${setting}\``),
  ])
  const steps = [
    `1. Open the link above, ${width}px wide`,
    "2. ",
    "",
    ...settings,
    `- Storybook built from ${commit ?? "a local checkout"}`,
  ]
  const fields = new URLSearchParams({
    template: "bug.yml",
    title: `Storybook: ${title.split("/").at(-1)}, ${name}`,
    url: link,
    steps: steps.join("\n"),
    browser: userAgent,
  })
  return `${NEW_ISSUE}?${fields}`
}
