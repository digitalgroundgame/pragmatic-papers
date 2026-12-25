import { expect, test, type Locator, type Page } from "@playwright/test"

import { SOCIAL_EMBEDS_SLUG } from "../../scripts/seed-e2e.constants"
import { LIVE_CARD, LIVE_CARD_HEIGHT, standInForPlatforms } from "./platformStandIns"

// The e2e seed files the social-embeds demo article (src/endpoints/seed/
// features/social-embeds.ts) under SOCIAL_EMBEDS_SLUG: one embed per platform,
// each carrying a saved snapshot, so the server renders the wrapper without
// calling the platform. No request leaves this site: it's aborted, or answered
// by a stand-in (platformStandIns.ts), so the run never depends on the network
// (or on a post still existing). The fallbacks a failed embed shows are
// covered by the SocialEmbed stories.

/** The saved text of the seeded posts that a live card replaces. */
const SAVED_TEXT = {
  bluesky: "I'm him, I'm that guy.",
  reddit: "Joe Biden elected president of the United States",
  twitter: "Sunsets don't get much better than this one",
}

const siteOrigin = (baseURL: string | undefined) =>
  new URL(baseURL ?? "http://localhost:8000").origin

const embedOf = (page: Page, platform: keyof typeof SAVED_TEXT) =>
  page.locator(`#seed-socialEmbed-${platform}`)

const PLATFORMS: { name: string; wrapper: (page: Page) => Locator }[] = [
  // Snapshot markup rendered into a container keyed by the block's id.
  { name: "Bluesky", wrapper: (page) => page.locator("#seed-socialEmbed-bluesky") },
  { name: "Reddit", wrapper: (page) => page.locator("#seed-socialEmbed-reddit") },
  { name: "Twitter/X", wrapper: (page) => page.locator("#seed-socialEmbed-twitter") },
  // Players: an iframe pointed at the platform's embed URL.
  { name: "TikTok", wrapper: (page) => page.locator('iframe[src*="tiktok.com"]') },
  { name: "YouTube", wrapper: (page) => page.locator('iframe[src*="youtube.com/embed/"]') },
]

/** Leaves the embed 200px under the bottom edge: close enough to load, not yet on screen. */
async function scrollToJustBelowTheWindow(embed: Locator): Promise<void> {
  await embed.evaluate((element) => {
    const top = element.getBoundingClientRect().top + window.scrollY
    window.scrollTo({ top: top - window.innerHeight - 200, behavior: "instant" })
  })
}

test("every platform's embed renders from its saved snapshot", async ({ page, baseURL }) => {
  const origin = siteOrigin(baseURL)
  await page.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  )
  await page.goto(`/articles/${SOCIAL_EMBEDS_SLUG}`)

  for (const { name, wrapper } of PLATFORMS) {
    await test.step(name, async () => {
      const embed = wrapper(page)
      await expect(embed).toHaveCount(1)
      await embed.scrollIntoViewIfNeeded()
      await expect(embed).toBeVisible()
    })
  }

  // With the platforms blocked, the saved text is what readers are left with.
  for (const [platform, text] of Object.entries(SAVED_TEXT)) {
    await expect(
      embedOf(page, platform as keyof typeof SAVED_TEXT)
        .getByText(text)
        .first(),
    ).toBeVisible()
  }

  // EmbedError is the fallback every platform renders when it can't embed:
  // an alert card offering "Click to view on <platform>".
  await expect(page.getByText(/^Click to view on /)).toHaveCount(0)
  await expect(page.getByText("Social Media platform is not supported.")).toHaveCount(0)
})

test("saved posts become live cards before the reader reaches them", async ({ page, baseURL }) => {
  const requested = await standInForPlatforms(page, siteOrigin(baseURL))
  await page.goto(`/articles/${SOCIAL_EMBEDS_SLUG}`)
  const viewportHeight = page.viewportSize()!.height

  await test.step("X's script waits until its post is near", async () => {
    // Bluesky's post comes first: once its card is in, scripts have had their chance to load.
    await scrollToJustBelowTheWindow(embedOf(page, "bluesky"))
    await expect(embedOf(page, "bluesky").getByText(SAVED_TEXT.bluesky)).toHaveCount(0)
    expect(requested.map((url) => new URL(url).hostname)).not.toContain("platform.twitter.com")
  })

  for (const platform of ["bluesky", "reddit", "twitter"] as const) {
    await test.step(platform, async () => {
      const embed = embedOf(page, platform)
      await scrollToJustBelowTheWindow(embed)
      await expect(embed.getByText(SAVED_TEXT[platform])).toHaveCount(0)

      const box = (await embed.boundingBox())!
      expect(box.y).toBeGreaterThanOrEqual(viewportHeight)
      expect(box.height).toBeGreaterThanOrEqual(LIVE_CARD_HEIGHT)

      await embed.scrollIntoViewIfNeeded()
      const card = platform === "twitter" ? embed : embed.frameLocator("iframe")
      await expect(card.getByText(LIVE_CARD[platform])).toBeVisible()
    })
  }
})

test("a deleted Bluesky post keeps its saved text", async ({ page, baseURL }) => {
  await standInForPlatforms(page, siteOrigin(baseURL), { blueskyPostDeleted: true })
  const lookup = page.waitForResponse(/embed\.bsky\.app\/oembed/)
  await page.goto(`/articles/${SOCIAL_EMBEDS_SLUG}`)

  const embed = embedOf(page, "bluesky")
  await embed.scrollIntoViewIfNeeded()
  await lookup
  // Reddit's card loads later than Bluesky's would have.
  await embedOf(page, "reddit").scrollIntoViewIfNeeded()
  await expect(embedOf(page, "reddit").getByText(SAVED_TEXT.reddit)).toHaveCount(0)

  await expect(embed.getByText(SAVED_TEXT.bluesky)).toBeVisible()
  await expect(embed.locator("iframe")).toHaveCount(0)
})
