import { blueskyAccounts } from "./bluesky"
import { cloudflareEmail, cloudflareWorker, cloudflareZone } from "./cloudflare"
import { githubRepo } from "./github"
import { googleAnalyticsProperty } from "./google/analytics"
import { listmonkServer } from "./listmonk/connection"
import { oauthApp } from "./oauth"
import { shopifyStore } from "./shopify"
import { substackPublications } from "./substack"
import { xAccounts } from "./x"
import { youtubeChannels } from "./youtube"
import { integrationStatus, type Integration, type IntegrationStatus } from "./types"
import { unsplashApp } from "./unsplash"

/**
 * Every outside connection this site has, declared in one place.
 *
 * Adding one: declare it here, next to its peers, and export it for its feature to import.
 */

/**
 * court-tracker — the federal judiciary dataset behind the Federal Courts interactive. A
 * private repository that publishes a tagged, immutable release per data build; the
 * interactive's feed adapter (`interactives/federal-courts/feed.ts`) is what knows the shape
 * of what it publishes.
 */
export const courtTracker = githubRepo({
  id: "github-court-tracker",
  label: "court-tracker data feed",
  defaultRepo: "digitalgroundgame/court-tracker",
  repoEnv: "COURT_TRACKER_REPO",
  tokenEnv: "COURT_TRACKER_GITHUB_TOKEN",
})

export { listmonkServer, shopifyStore }

/** Turnstile, which the newsletter signup form checks before subscribing anyone. */
export const cloudflareTurnstile: Integration = {
  id: "cloudflare-turnstile",
  label: "Newsletter signup bot check",
  service: "Cloudflare",
  describe: () => "cloudflare:turnstile",
  required: ["CLOUDFLARE_TURNSTILE_SECRET_KEY", "TURNSTILE_SITE_KEY"],
}

/**
 * The Cloudflare zone in front of every environment — production, staging and each PR
 * preview share it (`cloudflare/README.md`). Used to purge the edge cache when an editor's
 * save changes what anonymous readers should see (`src/hooks/purgeEdgeCache.ts`).
 *
 * Its token is not `CLOUDFLARE_API_TOKEN` (CI's, which deploys Storybook) nor the rules
 * tokens: a token scoped to **Zone → Cache Purge** on this zone only, set at runtime.
 */
export const cloudflareCache = cloudflareZone({
  id: "cloudflare-cache",
  label: "Cloudflare edge cache",
  zoneEnv: "CLOUDFLARE_ZONE_ID",
  tokenEnv: "CLOUDFLARE_PURGE_TOKEN",
})

/**
 * The Cloudflare Worker serving the public pages (`src/cloudflare/`), when this deployment
 * has one in front of it. Its cache (R2 and D1) is separate from this deployment's Next cache
 * and from Cloudflare's edge, so an editor's save clears it too (`src/hooks/purgeEdgeCache.ts`).
 *
 * `WORKER_URL` is set only on the Coolify app whose database the Worker reads (staging's
 * Worker: staging). The secret is `PAYLOAD_SECRET`, which the Worker shares with that app.
 */
export const cloudflareWorkerCache = cloudflareWorker({
  id: "cloudflare-worker",
  label: "Cloudflare Worker cache",
  urlEnv: "WORKER_URL",
  secretEnv: "PAYLOAD_SECRET",
})

/**
 * Our YouTube channels, which the ticker watches for a live or upcoming broadcast.
 * A plain Data API key from any Google Cloud project with "YouTube Data API v3" enabled; it
 * reads public data only.
 */
export const youtubeLive = youtubeChannels({
  id: "youtube-live",
  label: "YouTube channels",
  channelsEnv: "YOUTUBE_CHANNEL_IDS",
  keyEnv: "YOUTUBE_API_KEY",
})

/** Our Bluesky accounts, whose posts run in the ticker. */
export const blueskyPosts = blueskyAccounts({
  id: "bluesky-posts",
  label: "Bluesky posts",
  defaultHandles: ["thepragmaticpapers.bsky.social"],
  handlesEnv: "BLUESKY_HANDLES",
})

/**
 * Our Substack publications, whose posts run in the ticker. Read from each one's public RSS
 * feed, so it needs no key. Only podcast episodes and videos unless the admin picks other
 * types: the written posts are mostly our own articles, syndicated.
 */
export const substackPosts = substackPublications({
  id: "substack-posts",
  label: "Substack posts",
  defaultPublications: ["thepragmaticpapers"],
  defaultTypes: ["podcast", "video"],
  publicationsEnv: "SUBSTACK_PUBLICATIONS",
})

/**
 * Our X accounts, whose posts run in the ticker. Reading posts needs a paid X API plan or
 * pay-per-use credits on the app behind the token.
 */
export const xPosts = xAccounts({
  id: "x-posts",
  label: "X posts",
  defaultUsernames: ["PragPapers"],
  usernamesEnv: "X_USERNAMES",
  tokenEnv: "X_BEARER_TOKEN",
})

/**
 * Unsplash — the photo library editors can search from Media's upload controls and save
 * into Media (`collections/Media/components/Unsplash`). The key is the application's Access
 * Key; `UNSPLASH_APP_NAME` is its name on unsplash.com/oauth/applications, used for the
 * referral parameters Unsplash's guidelines ask every link back to carry.
 */
export const unsplash = unsplashApp({
  id: "unsplash",
  label: "Unsplash photo search",
  keyEnv: "UNSPLASH_ACCESS_KEY",
  appNameEnv: "UNSPLASH_APP_NAME",
  defaultAppName: "pragmatic_papers_development",
})

/**
 * The OAuth applications behind "Sign in with …" on the admin's login page (the `sso`
 * experiment, `src/plugins/sso`). Each provider's button appears once its two variables are
 * set; its application must list
 * `<SERVER_URL>/api/auth/callback/<google|discord|destiny|digitalgroundgame>` as a redirect URI.
 */
export const googleSignIn = oauthApp({
  id: "google-sign-in",
  label: "Sign in with Google",
  service: "Google",
  clientIdEnv: "GOOGLE_CLIENT_ID",
  clientSecretEnv: "GOOGLE_CLIENT_SECRET",
})

export const discordSignIn = oauthApp({
  id: "discord-sign-in",
  label: "Sign in with Discord",
  service: "Discord",
  clientIdEnv: "DISCORD_CLIENT_ID",
  clientSecretEnv: "DISCORD_CLIENT_SECRET",
})

/**
 * Destiny.gg allows one application per account, with one redirect URL that callbacks must
 * start with, and shows its secret only when it's regenerated (the one it's created with
 * isn't the one its token exchange checks).
 */
export const destinySignIn = oauthApp({
  id: "destiny-sign-in",
  label: "Sign in with Destiny.gg",
  service: "Destiny.gg",
  clientIdEnv: "DESTINY_CLIENT_ID",
  clientSecretEnv: "DESTINY_CLIENT_SECRET",
})

/**
 * Digital Ground Game's Authentik: the "pragmatic-papers" OAuth2/OIDC application on
 * auth.digitalgroundgame.org for production, "pragmatic-papers-dev" for staging, previews and
 * local development (their blueprint is in digitalgroundgame/authentik-management-service).
 * `AUTHENTIK_URL` only needs setting to point at another instance.
 */
export const dggSignIn = oauthApp({
  id: "dgg-sign-in",
  label: "Sign in with Digital Ground Game",
  service: "Authentik",
  clientIdEnv: "AUTHENTIK_CLIENT_ID",
  clientSecretEnv: "AUTHENTIK_CLIENT_SECRET",
  baseUrlEnv: "AUTHENTIK_URL",
  defaultBaseUrl: "https://auth.digitalgroundgame.org",
})

/**
 * The site's GA4 property, read back through the Data API with a service account that has
 * Viewer on it: the Stats tab on each article (`collections/Articles/stats`). Only production
 * has a property with readers in it. The recommendations job reads the same variables.
 */
export const googleAnalytics = googleAnalyticsProperty({
  id: "google-analytics",
  label: "Google Analytics reports",
  propertyEnv: "GA4_PROPERTY_ID",
  emailEnv: "GOOGLE_SERVICE_ACCOUNT_EMAIL",
  keyEnv: "GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY",
})

/**
 * The site's own mail, through Cloudflare Email Sending: Payload's password resets and form
 * notifications, and Better Auth's verification links (`payload.config.ts` installs it as
 * Payload's email adapter). Unset, Payload writes each email to the log instead, as local dev
 * and PR previews do. `EMAIL_FROM` must be on a domain onboarded to Email Sending, and the
 * token is an account API token with **Email Sending: Edit** only.
 */
export const siteEmail = cloudflareEmail({
  id: "cloudflare-email",
  label: "Site email",
  accountEnv: "CLOUDFLARE_ACCOUNT_ID",
  tokenEnv: "CLOUDFLARE_EMAIL_TOKEN",
  fromEnv: "EMAIL_FROM",
  fromNameEnv: "EMAIL_FROM_NAME",
  defaultFromName: "The Pragmatic Papers",
})

/** Declaration order is display order. */
export const INTEGRATIONS: readonly Integration[] = [
  courtTracker,
  shopifyStore,
  cloudflareCache,
  cloudflareWorkerCache,
  siteEmail,
  youtubeLive,
  blueskyPosts,
  substackPosts,
  xPosts,
  unsplash,
  googleAnalytics,
  listmonkServer,
  cloudflareTurnstile,
  googleSignIn,
  discordSignIn,
  destinySignIn,
  dggSignIn,
]

export function getIntegration(id: string): Integration | null {
  return INTEGRATIONS.find((i) => i.id === id) ?? null
}

/** What every connection reports about itself right now. Names of missing vars, never values. */
export function integrationStatuses(): IntegrationStatus[] {
  return INTEGRATIONS.map(integrationStatus)
}

export type { Integration, IntegrationStatus } from "./types"
export { describeStatus, integrationStatus } from "./types"
