import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, within } from "storybook/test"

import type { NewsletterSubscription } from "@/endpoints/newsletter/subscription"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { Newsletter } from "./Newsletter"

const email = "ada@example.com"

/** Answers `/api/newsletter/subscription`, or 404 (no mailing list here) when null. */
function serve(subscription: NewsletterSubscription | null) {
  return () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async (_url, init) => {
      if (!subscription) return Response.json({}, { status: 404 })
      if (init?.method === "POST") return Response.json({ email, status: "subscribed" })
      if (init?.method === "DELETE") return Response.json({ email, status: "none" })
      return Response.json(subscription)
    })
    return () => fetchSpy.mockRestore()
  }
}

const meta = {
  title: "Components/Account/Newsletter",
  component: Newsletter,
  parameters: isolatedDocs("240px"),
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-xl p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Newsletter>

export default meta
type Story = StoryObj<typeof meta>

export const NotSubscribed: Story = {
  beforeEach: serve({ email, status: "none" }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Subscribe" }))
    await expect(await canvas.findByRole("button", { name: "Unsubscribe" })).toBeEnabled()
    await expect(canvas.getByText(/One article a day goes to/)).toBeInTheDocument()
  },
}

export const Subscribed: Story = { beforeEach: serve({ email, status: "subscribed" }) }
export const Pending: Story = { beforeEach: serve({ email, status: "pending" }) }
export const Blocked: Story = { beforeEach: serve({ email, status: "blocked" }) }
export const NoEmailAddress: Story = { beforeEach: serve({ email: null, status: "none" }) }
