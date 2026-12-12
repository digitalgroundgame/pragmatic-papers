import { Octokit } from "@octokit/rest"

/** What `new Response(text)` labels its body with when given no content type. */
const DEFAULT_TYPE = "text/plain;charset=UTF-8"

/**
 * An Octokit, like the one actions/github-script hands the scripts, that sends its requests
 * to `fetch`: a test's fake GitHub. A fake that answers with `new Response(text)` and no
 * content type gets it relabelled as JSON when it parses as JSON, as GitHub's answers are,
 * for Octokit to parse it. Give a raw file's answer GitHub's own type,
 * `text/plain; charset=utf-8`, to keep it text.
 */
export function fakeOctokit(fetch: (url: string, init: RequestInit) => Promise<Response>): Octokit {
  return new Octokit({
    request: {
      fetch: async (url: string, init: RequestInit) => {
        const response = await fetch(url, init)
        if (response.status === 204 || response.headers.get("content-type") !== DEFAULT_TYPE)
          return response
        const text = await response.text()
        let json = true
        try {
          JSON.parse(text)
        } catch {
          json = false
        }
        const headers = new Headers(response.headers)
        if (json) headers.set("content-type", "application/json")
        return new Response(text, { status: response.status, headers })
      },
    },
  })
}
