import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, screen, spyOn, userEvent, waitFor } from "storybook/test"

import { isolatedDocs } from "@/stories/isolatedDocs"

import { NewsletterPanel } from "./Panel"

const meta = {
  title: "Components/NewsletterPopup",
  component: NewsletterPanel,
  parameters: { layout: "fullscreen", ...isolatedDocs("640px") },
  args: { open: true, accounts: true, onClose: fn() },
  beforeEach: () => {
    localStorage.removeItem("pp:newsletter-popup")
  },
  render: (args) => (
    <div className="h-[200vh] p-8">
      <p>The article the reader was in the middle of.</p>
      <NewsletterPanel {...args} />
    </div>
  ),
} satisfies Meta<typeof NewsletterPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ args }) => {
    const popup = await screen.findByRole("dialog", { name: "Get Daily Pragmatic Papers" })
    await expect(popup).toHaveAccessibleDescription(/One article a day/)
    await waitFor(() => expect(popup).toHaveFocus())
    await expect(popup.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      Math.floor(window.innerHeight / 3) - 1,
    )
    // The keyboard goes to the form first, and stays inside the popup.
    await userEvent.tab()
    await expect(screen.getByLabelText("Email address")).toHaveFocus()
    await userEvent.keyboard("{Escape}")
    await expect(args.onClose).toHaveBeenCalledOnce()
  },
}

/** Where readers can't make accounts, there's no sign-in to offer. */
export const NoAccounts: Story = {
  args: { accounts: false },
  play: async () => {
    await screen.findByRole("dialog")
    await expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument()
  },
}

export const Subscribed: Story = {
  beforeEach: () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async () =>
      Response.json({ ok: true }),
    )
    return () => fetchSpy.mockRestore()
  },
  play: async () => {
    await userEvent.type(await screen.findByLabelText("Email address"), "reader@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Sign Up" }))
    await expect(await screen.findByText(/Check your inbox/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole("button", { name: "Keep reading" })).toHaveFocus())
  },
}

/** An error stays readable on the brand fill, where the usual red wouldn't be. */
export const Rejected: Story = {
  beforeEach: () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async () =>
      Response.json({ error: "Please enter a valid email address." }, { status: 400 }),
    )
    return () => fetchSpy.mockRestore()
  },
  play: async () => {
    const email = await screen.findByLabelText("Email address")
    await userEvent.type(email, "reader@example.com")
    await userEvent.click(screen.getByRole("button", { name: "Sign Up" }))
    const error = await screen.findByRole("alert")
    await expect(getComputedStyle(error).color).toBe("rgb(255, 255, 255)")
    await expect(getComputedStyle(email).backgroundColor).toBe("rgb(255, 255, 255)")
    await expect(screen.getByRole("button", { name: "No thanks" })).toBeInTheDocument()
  },
}
