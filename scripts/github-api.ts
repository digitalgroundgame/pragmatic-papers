/**
 * The GitHub REST client the CI scripts share: one repository, one token, JSON in and out.
 * Run under plain Node 24 like the scripts that import it, so a workflow that runs one of
 * them from a sparse checkout lists this file too (`tests/scripts/github-api.test.ts`
 * checks every workflow does).
 *
 *   const gh = githubClient({ repo, token, fetch: deps.fetch })
 *   const pull = await gh.json<Pull>("/pulls/12")              // this repository
 *   await gh.json("/issues/12/comments", { method: "POST", body: { body: "Hi" } })
 *   const files = await gh.pages<File>("/pulls/12/files")       // every page of a list
 *   await gh.json(`${API}/search/issues?q=…`)                   // anywhere else in the API
 *
 * A failed request throws a `GithubApiError` carrying the status, with the method, URL and the
 * start of GitHub's answer in its message.
 */

export const API = "https://api.github.com"

export class GithubApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = "GithubApiError"
    this.status = status
  }
}

export interface GithubClientOptions {
  /** "owner/name": paths starting with "/" are under `/repos/<repo>`. */
  repo: string
  /** Sent as a Bearer token when set; a public repository's reads need none. */
  token?: string | null
  fetch?: typeof fetch
}

export interface RequestOptions {
  method?: string
  /** Sent as JSON. */
  body?: unknown
  /** `raw` asks for a file's contents as they are (`application/vnd.github.raw`). */
  accept?: "json" | "raw"
}

/** How much of GitHub's answer an error message keeps. */
const ERROR_TEXT_MAX = 500

export interface GithubClient {
  repo: string
  /** The response, once GitHub answered with a 2xx. */
  request: (path: string, init?: RequestOptions) => Promise<Response>
  /** The answer's JSON, or null for 204 No Content. */
  json: <T>(path: string, init?: RequestOptions) => Promise<T>
  /**
   * Every item of a list, a page of 100 at a time, up to `maxPages` (10 by default). `path` may
   * carry its own query.
   */
  pages: <T>(path: string, options?: { maxPages?: number }) => Promise<T[]>
}

export function githubClient({
  repo,
  token,
  fetch: fetchImpl = fetch,
}: GithubClientOptions): GithubClient {
  const url = (path: string) => (path.startsWith("https://") ? path : `${API}/repos/${repo}${path}`)

  /** The response, once GitHub answered with a 2xx. */
  async function request(path: string, init: RequestOptions = {}): Promise<Response> {
    const method = init.method ?? "GET"
    const target = url(path)
    const response = await fetchImpl(target, {
      method,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      headers: {
        Accept:
          init.accept === "raw" ? "application/vnd.github.raw" : "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
    })
    if (!response.ok) {
      const text = await response.text().catch(() => "")
      throw new GithubApiError(
        `${method} ${target.split("?")[0]} → ${response.status}: ${text.slice(0, ERROR_TEXT_MAX)}`,
        response.status,
      )
    }
    return response
  }

  /** The answer's JSON, or null for 204 No Content. */
  async function json<T>(path: string, init?: RequestOptions): Promise<T> {
    const response = await request(path, init)
    return (response.status === 204 ? null : await response.json()) as T
  }

  /**
   * Every item of a list, a page of 100 at a time, up to `maxPages` (GitHub's own `--paginate`
   * can stop after one page). `path` may carry its own query.
   */
  async function pages<T>(
    path: string,
    { maxPages = 10 }: { maxPages?: number } = {},
  ): Promise<T[]> {
    const items: T[] = []
    const joiner = path.includes("?") ? "&" : "?"
    for (let page = 1; page <= maxPages; page++) {
      const batch = await json<T[]>(`${path}${joiner}per_page=100&page=${page}`)
      items.push(...batch)
      if (batch.length < 100) break
    }
    return items
  }

  return { repo, request, json, pages }
}
