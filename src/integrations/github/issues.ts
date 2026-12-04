/**
 * Reading a repository's open issues by label: one page of the issues API, pull requests
 * left out (the API lists them as issues too).
 */
import { isRecord } from "@/utilities/isRecord"

export interface GithubIssue {
  number: number
  title: string
  body: string
  url: string
  updatedAt: string
}

export interface OpenIssuesOptions {
  /** "owner/name" */
  repo: string
  label: string
  token?: string | null
  fetchImpl?: typeof fetch
}

/** Up to 100 open issues with `label`, most recently updated first. Throws on a failed request. */
export async function openIssues({
  repo,
  label,
  token,
  fetchImpl = fetch,
}: OpenIssuesOptions): Promise<GithubIssue[]> {
  const params = new URLSearchParams({
    labels: label,
    state: "open",
    sort: "updated",
    per_page: "100",
  })
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/issues?${params}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (!response.ok) throw new Error(`GitHub issues for ${repo}: ${response.status}`)
  const items: unknown = await response.json()
  if (!Array.isArray(items)) return []
  const issues: GithubIssue[] = []
  for (const item of items) {
    if (!isRecord(item) || "pull_request" in item) continue
    if (typeof item.number !== "number" || typeof item.html_url !== "string") continue
    issues.push({
      number: item.number,
      title: typeof item.title === "string" ? item.title : "",
      body: typeof item.body === "string" ? item.body : "",
      url: item.html_url,
      updatedAt: typeof item.updated_at === "string" ? item.updated_at : "",
    })
  }
  return issues
}
