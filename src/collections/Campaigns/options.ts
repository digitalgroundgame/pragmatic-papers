/** `unstable_cache` tag on the running campaigns, apart from the query so hooks can import it. */
export const CAMPAIGNS_TAG = "campaigns"

/** What a campaign puts in front of a reader. Each has its panel in `src/components/CampaignPopup`. */
export const CAMPAIGN_SHOWS = [
  { label: "Newsletter sign-up", value: "newsletter" },
  { label: "Message with a button", value: "message" },
  { label: "Message beside the reader's card", value: "card" },
] as const
export type CampaignShows = (typeof CAMPAIGN_SHOWS)[number]["value"]

export const CAMPAIGN_AUDIENCES = [
  { label: "Readers who aren't signed in", value: "signedOut" },
  { label: "Signed-in readers", value: "signedIn" },
  { label: "Everyone", value: "everyone" },
] as const
export type CampaignAudience = (typeof CAMPAIGN_AUDIENCES)[number]["value"]

/** The parts of the site people come to read. Anywhere else a popup would be in the way. */
export const CAMPAIGN_SECTIONS = [
  { label: "Home page", value: "home" },
  { label: "Articles", value: "articles" },
  { label: "Volumes", value: "volumes" },
  { label: "Topics", value: "topics" },
  { label: "Contributors", value: "contributors" },
] as const
export type CampaignSection = (typeof CAMPAIGN_SECTIONS)[number]["value"]

export const ALL_SECTIONS: CampaignSection[] = CAMPAIGN_SECTIONS.map(({ value }) => value)

export const DEFAULT_DELAY_SECONDS = 5
export const DEFAULT_COOLDOWN_DAYS = 30
