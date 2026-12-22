/**
 * Stands in for the packages in `WORKER_STUBS` and, in server code, `WORKER_SERVER_STUBS`
 * (`../withCloudflare.ts`) in the Cloudflare Worker build. The Worker renders the public
 * site; the code paths that need these run on Coolify, so calling one in the Worker is a
 * bug and throws. undici's `Agent` is the exception: it only constructs.
 */
const unavailable = (name: string) => () => {
  throw new Error(`${name} isn't available in the Cloudflare Worker build`)
}

// `sharp`, through `../sharp.ts`.
export default unavailable("sharp")

// `@google-analytics/data`, which only the updateRecommendations job and the article Stats tab
// (admin only, so never in the Worker) use.
export class BetaAnalyticsDataClient {
  constructor() {
    unavailable("@google-analytics/data")()
  }
}

// `undici`, which only Payload's upload-from-URL (safeFetch) imports. safeFetch builds its
// Agent when it loads, so that's allowed; fetching through it throws.
export class Agent {}
const undiciFetch = unavailable("undici")
export { undiciFetch as fetch }

// `lottie-react`, whose player the server never renders (AnimatedLogo.lazy.tsx).
export const LottieLight = unavailable("lottie-react")
