import { describe, expect, it, vi } from "vitest"

vi.mock("@/components/AdminBar", () => ({ AdminBar: () => null, AdminBarHint: () => null }))
vi.mock("@/components/BetaBadge", () => ({ BetaFeaturesProvider: () => null }))
vi.mock("@/data/betaFeatures", () => ({ getBetaFeatures: vi.fn() }))
vi.mock("@/Footer/Component", () => ({ Footer: () => null }))
vi.mock("@/Header/Component", () => ({ Header: () => null }))
vi.mock("@/components/GoogleAnalytics.lazy", () => ({ GoogleAnalytics: () => null }))
vi.mock("@/components/ReadingBeacon", () => ({ ReadingBeacon: () => null }))
vi.mock("../fonts", () => ({ fontVariables: "" }))

const getSiteName = vi.hoisted(() => vi.fn(async () => "The Daily Pragmatist"))
vi.mock("@/data/siteName", () => ({ getSiteName }))

const { generateMetadata } = await import("../layout")

describe("the root layout's metadata", () => {
  it("advertises the Articles and Volumes RSS feeds in every page's <head>", async () => {
    const metadata = await generateMetadata()

    expect(metadata.alternates?.types?.["application/rss+xml"]).toEqual([
      { url: "/articles/feed.xml", title: "The Daily Pragmatist - Articles RSS Feed" },
      { url: "/volumes/feed.xml", title: "The Daily Pragmatist - Volumes RSS Feed" },
    ])
    expect(metadata.openGraph).toMatchObject({ siteName: "The Daily Pragmatist" })
  })
})
