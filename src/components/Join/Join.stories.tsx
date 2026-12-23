import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, within } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { Join } from "."

/** Answers `/api/account`. */
const serve =
  (body: unknown, status = 200) =>
  () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async () =>
      Response.json(body, { status }),
    )
    return () => fetchSpy.mockRestore()
  }

const signedOut = {
  message: "Sign in first.",
  providers: [
    { id: "destiny", label: "Destiny.gg" },
    { id: "google", label: "Google" },
    { id: "discord", label: "Discord" },
  ],
}

const meta = {
  title: "Components/Join",
  component: Join,
  parameters: isolatedDocs("480px"),
  args: { accounts: true },
  decorators: [
    (Story) => (
      <div className="container p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Join>

export default meta
type Story = StoryObj<typeof meta>

export const SignedOut: Story = {
  beforeEach: serve(signedOut, 401),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("button", { name: "Sign in with Destiny.gg" }),
    ).toBeEnabled()
    await expect(canvas.getByRole("link", { name: "Open Discord" })).toHaveAttribute(
      "href",
      "https://discord.gg/digitalgroundgame",
    )
  },
}

export const SignedIn: Story = {
  beforeEach: serve({ name: "Ada Reader", email: null, managedInAdmin: false }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("link", { name: "Go to your account" })).toHaveAttribute(
      "href",
      "/account",
    )
    await expect(canvas.queryByRole("button", { name: /Sign in/ })).not.toBeInTheDocument()
  },
}

export const DiscordOnly: Story = {
  args: { accounts: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Open Discord" })).toBeInTheDocument()
    await expect(canvas.queryByRole("heading", { name: /Log in/ })).not.toBeInTheDocument()
  },
}
