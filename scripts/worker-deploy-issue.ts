/**
 * Keeps one open GitHub issue per Worker while its deploy is failing, so a broken
 * staging or production Worker can't fail push after push unnoticed. Run by the last
 * job of .github/workflows/worker.yml, through actions/github-script, which hands it an
 * authenticated Octokit (`github`):
 *
 *   const { run } = await import(`${process.env.GITHUB_WORKSPACE}/scripts/worker-deploy-issue.ts`)
 *   await run({ github, env: process.env, log: core.info })
 *
 * - The deploy failed: open "Worker deploy failing: <target>" (labelled `ci`), or comment
 *   on the one already open, with the commit and the run.
 * - It passed: comment on that issue and close it.
 * - Cancelled (a newer push took over): nothing.
 *
 * Reads GITHUB_REPOSITORY, GITHUB_SHA, RUN_URL, TARGET (staging or production) and RESULT
 * (the deploy job's result).
 */
import type { Octokit } from "@octokit/rest"

export const LABEL = "ci"

export interface Config {
  repo: string
  sha: string
  runUrl: string
  target: string
  result: string
}

export interface Deps {
  github: Octokit
  log: (message: string) => void
}

export const issueTitle = (target: string): string => `Worker deploy failing: ${target}`

export function readConfig(env: Record<string, string | undefined>): Config {
  const read = (name: string) => {
    const value = env[name]
    if (!value) throw new Error(`${name} is not set`)
    return value
  }
  return {
    repo: read("GITHUB_REPOSITORY"),
    sha: read("GITHUB_SHA"),
    runUrl: read("RUN_URL"),
    target: read("TARGET"),
    result: read("RESULT"),
  }
}

export function failureBody(config: Config): string {
  return [
    `The ${config.target} Worker's deploy (\`.github/workflows/worker.yml\`) failed on ${config.sha.slice(0, 7)}: ${config.runUrl}`,
    "",
    "Until a deploy passes, the Worker keeps serving the last build that did. Each failed push adds a comment here, and the next deploy that passes closes this issue.",
  ].join("\n")
}

export async function main(config: Config, { github, log }: Deps): Promise<void> {
  if (config.result !== "success" && config.result !== "failure") {
    log(`The deploy was ${config.result}; nothing to report.`)
    return
  }
  const [owner = "", repo = ""] = config.repo.split("/")
  const title = issueTitle(config.target)
  const open = await github.paginate(github.rest.issues.listForRepo, {
    owner,
    repo,
    state: "open",
    labels: LABEL,
    per_page: 100,
  })
  const issue = open.find((item) => !item.pull_request && item.title === title)
  const short = config.sha.slice(0, 7)

  if (config.result === "failure") {
    if (issue) {
      await github.rest.issues.createComment({
        owner,
        repo,
        issue_number: issue.number,
        body: `Still failing on ${short}: ${config.runUrl}`,
      })
      log(`Commented on #${issue.number}.`)
    } else {
      const { data } = await github.rest.issues.create({
        owner,
        repo,
        title,
        body: failureBody(config),
        labels: [LABEL],
      })
      log(`Opened #${data.number}.`)
    }
    return
  }

  if (!issue) return
  await github.rest.issues.createComment({
    owner,
    repo,
    issue_number: issue.number,
    body: `Deployed again on ${short}: ${config.runUrl}`,
  })
  await github.rest.issues.update({
    owner,
    repo,
    issue_number: issue.number,
    state: "closed",
    state_reason: "completed",
  })
  log(`Closed #${issue.number}.`)
}

/** The github-script entry point. */
export const run = ({
  env,
  ...deps
}: Deps & { env: Record<string, string | undefined> }): Promise<void> => main(readConfig(env), deps)
