import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, screen, userEvent, waitFor } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { MessagePanel } from "./MessagePanel"

/** A message campaign. What a newsletter campaign shows is under NewsletterPopup. */
const meta = {
  title: "Components/CampaignPopup",
  component: MessagePanel,
  parameters: { layout: "fullscreen", ...isolatedDocs("640px") },
  args: {
    open: true,
    message: {
      heading: "Make your library card yours",
      text: "Pick its paper, its border and the seals on it. Your card is on your account page.",
      button: { label: "Design your card", href: "#account", newTab: false },
    },
    onClose: fn(),
    onDone: fn(),
  },
  render: (args) => (
    // Following the button would take the story's frame with it.
    <div className="h-[200vh] p-8" onClickCapture={(event) => event.preventDefault()}>
      <p>The article the reader was in the middle of.</p>
      <MessagePanel {...args} />
    </div>
  ),
} satisfies Meta<typeof MessagePanel>

export default meta
type Story = StoryObj<typeof meta>

export const Message: Story = {
  play: async ({ args }) => {
    const popup = await screen.findByRole("dialog", { name: "Make your library card yours" })
    await expect(popup).toHaveAccessibleDescription(/Pick its paper/)
    await waitFor(() => expect(popup).toHaveFocus())
    await userEvent.tab()
    await expect(screen.getByRole("link", { name: "Design your card" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expect(args.onDone).toHaveBeenCalledOnce()
    await userEvent.keyboard("{Escape}")
    await expect(args.onClose).toHaveBeenCalledOnce()
  },
}

/** The longest heading, without the optional text, and a link that opens a new tab. */
export const LongHeading: Story = {
  args: {
    message: {
      heading: "Our readers' survey closes on Friday: tell us what we should be writing about",
      button: { label: "Take the survey", href: "https://example.com", newTab: true },
    },
  },
  play: async () => {
    const link = await screen.findByRole("link", { name: "Take the survey" })
    await expect(link).toHaveAttribute("target", "_blank")
  },
}
