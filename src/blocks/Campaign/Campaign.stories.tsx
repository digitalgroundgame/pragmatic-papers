import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, waitFor, within } from "storybook/test"

import { CardPreview } from "@/components/CampaignPopup/CardPreview"
import type { RunningCampaign } from "@/data/campaigns"
import { ownCard } from "@/stories/fixtures/ownCard"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { CampaignBanner } from "./Component.client"

const campaign: RunningCampaign = {
  id: 1,
  shows: "message",
  audience: "everyone",
  sections: [],
  delaySeconds: 5,
  cooldownDays: 30,
  message: {
    heading: "Tell us what to write about next",
    text: "Our readers' survey takes two minutes and closes on Friday.",
    button: { label: "Take the survey", href: "#survey", newTab: false },
  },
}

/** What the Campaign block shows one reader: the first running campaign that's for them. */
const meta = {
  title: "Blocks/Campaign",
  component: CampaignBanner,
  parameters: { layout: "fullscreen", ...isolatedDocs("420px") },
  args: { campaign, siteName: "The Pragmatic Papers" },
} satisfies Meta<typeof CampaignBanner>

export default meta
type Story = StoryObj<typeof meta>

export const Message: Story = {
  play: async ({ canvasElement }) => {
    const banner = within(canvasElement).getByRole("region", { name: campaign.message!.heading })
    await expect(within(banner).getByRole("link", { name: "Take the survey" })).toBeVisible()
  },
}

export const Newsletter: Story = {
  args: { campaign: { ...campaign, shows: "newsletter", message: undefined } },
}

/** The reader's card, which comes together when it's scrolled into view. */
export const WithCard: Story = {
  args: {
    campaign: {
      ...campaign,
      shows: "card",
      message: {
        heading: "Make your card yours",
        text: "Pick its paper, its border and the seals on it. It's on your account page.",
        button: { label: "Design your card", href: "#account", newTab: false },
      },
    },
    card: { own: ownCard, Preview: CardPreview },
  },
  play: async ({ canvasElement }) => {
    const card = await within(canvasElement).findByLabelText("Your card")
    await waitFor(() => expect(card).toBeVisible(), { timeout: 4000 })
    await waitFor(
      () => expect(card.getAnimations({ subtree: true }).map((each) => each.playState)).toEqual([]),
      { timeout: 6000 },
    )
  },
}
