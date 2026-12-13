/**
 * The commit this deployment runs (null where nothing sets it, like `pnpm dev` and the
 * Worker). An image built in GitHub Actions carries it as `IMAGE_COMMIT`: Coolify sets
 * `SOURCE_COMMIT` to `HEAD` on a Docker Image app's container. One Coolify builds itself
 * gets the real commit as `SOURCE_COMMIT` at runtime.
 *
 * `.github/workflows/deployments.yml` polls it on staging and production after each push,
 * to mark the push's GitHub Deployment live once the site answers with that commit. Public,
 * like the Sentry release in every page's scripts, and never cached, so the edge can't
 * answer with the previous release's commit.
 */
export const dynamic = "force-dynamic"

export function GET(): Response {
  return Response.json(
    { commit: process.env.IMAGE_COMMIT || process.env.SOURCE_COMMIT || null },
    { headers: { "Cache-Control": "no-store" } },
  )
}
