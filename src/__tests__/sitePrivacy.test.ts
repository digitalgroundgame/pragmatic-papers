import type { Config, Payload } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { storageName } from "@/charts/whip-count/WhipCount"
import { POPUP_KEY } from "@/components/NewsletterPopup/memory"
import { STOPPED_KEY } from "@/components/Snowfall/snow"
import { TICKER_PAUSED_KEY } from "@/components/Ticker/pause"
import { ADMIN_BAR_HINT_KEY } from "@/components/AdminBar/hint"
import { SEEN_KEY_PREFIX } from "@/components/Fresh/store"
import { privacyPolicyPage } from "@/collections/Pages/starterPages/privacyPolicy"
import { listmonkServer } from "@/integrations"
import { SITE_PRIVACY, sitePrivacy } from "@/sitePrivacy"
import { declaredPrivacy, declarePrivacy } from "@/utilities/privacy"

const polls = { slug: "polls", name: "Polls", privacy: {} }

const draft = async (): Promise<string> => {
  const config = sitePrivacy({} as Config)
  return JSON.stringify(await privacyPolicyPage({ config } as unknown as Payload))
}

describe("sitePrivacy", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_ANALYTICS_ID", "")
    for (const name of listmonkServer.required) vi.stubEnv(name, "")
  })
  afterEach(() => vi.unstubAllEnvs())

  it("adds the site's declarations after the plugins'", () => {
    const config = sitePrivacy(declarePrivacy({} as Config, polls))
    expect(declaredPrivacy(config)).toEqual([polls, ...SITE_PRIVACY])
  })

  it("leaves a service that isn't set up here out of the policy", async () => {
    const page = await draft()
    expect(page).toContain("Embedded posts and videos")
    expect(page).toContain("Cloudflare")
    expect(page).not.toContain("_ga_*")
    expect(page).not.toContain("Listmonk")
  })

  it("covers Google Analytics and the newsletter once they're set up", async () => {
    vi.stubEnv("GOOGLE_ANALYTICS_ID", "G-TEST")
    for (const name of listmonkServer.required) vi.stubEnv(name, "1")
    const page = await draft()
    expect(page).toContain("_ga_*")
    expect(page).toContain("Listmonk")
  })

  it("names the localStorage keys the components really use", () => {
    const names = SITE_PRIVACY.flatMap(({ privacy }) => privacy.storage ?? []).map((s) => s.name)
    expect(names).toEqual(
      expect.arrayContaining([
        TICKER_PAUSED_KEY,
        `${SEEN_KEY_PREFIX}*`,
        ADMIN_BAR_HINT_KEY,
        POPUP_KEY,
        STOPPED_KEY,
        storageName("*"),
      ]),
    )
  })
})
