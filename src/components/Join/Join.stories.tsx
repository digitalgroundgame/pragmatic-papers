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
  parameters: { ...isolatedDocs("640px"), layout: "fullscreen" },
  args: {
    accounts: true,
    copyright: {
      type: "custom",
      url: "https://digitalgroundgame.org",
      label: "Digital Ground Game",
    },
  },
} satisfies Meta<typeof Join>

export default meta
type Story = StoryObj<typeof meta>

export const SignedOut: Story = {
  beforeEach: serve(signedOut, 401),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("button", { name: "Continue with Destiny.gg" }),
    ).toBeEnabled()
    await expect(canvas.getByRole("link", { name: "Join our Discord" })).toHaveAttribute(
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
    await expect(canvas.queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument()
  },
}

/** While readers can't make accounts, staff still sign in with email. */
export const StaffOnly: Story = {
  args: { accounts: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Continue with email" })).toHaveAttribute(
      "href",
      "/admin/login",
    )
    await expect(canvas.getByRole("link", { name: "Join our Discord" })).toBeInTheDocument()
    await expect(canvas.queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument()
  },
}
