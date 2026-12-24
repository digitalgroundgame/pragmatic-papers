import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test"

import type { Likes } from "@/plugins/likes"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { LikeButton, LikesProvider } from "."

/** Answers `/api/likes/:id`, and likes or unlikes on a tap. */
const serve = (first: Likes, save?: () => Response) => () => {
  let likes = first
  const fetchSpy = spyOn(window, "fetch").mockImplementation(async (_input, init) => {
    if (init?.method !== "POST") return Response.json(likes)
    if (save) return save()
    const { liked } = JSON.parse(String(init.body)) as { liked: boolean }
    likes = { ...likes, liked, count: likes.count && likes.count + (liked ? 1 : -1) }
    return Response.json(likes)
  })
  return () => fetchSpy.mockRestore()
}

const meta = {
  title: "Components/LikeButton",
  component: LikeButton,
  parameters: isolatedDocs("120px"),
  decorators: [
    (Story) => (
      <LikesProvider enabled articleId={1} slug="the-case-for-ranked-choice">
        <Story />
      </LikesProvider>
    ),
  ],
} satisfies Meta<typeof LikeButton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  beforeEach: serve({ count: 1204, liked: false, signedIn: true }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = await canvas.findByRole("button", { name: "Like 1,204" })
    await userEvent.click(button)
    await expect(await canvas.findByRole("button", { name: "Like 1,205" })).toHaveAttribute(
      "aria-pressed",
      "true",
    )
    await userEvent.click(button)
    await expect(await canvas.findByRole("button", { name: "Like 1,204" })).toHaveAttribute(
      "aria-pressed",
      "false",
    )
  },
}

export const Liked: Story = {
  beforeEach: serve({ count: 12, liked: true, signedIn: true }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("button", { name: "Like 12" }),
    ).toHaveAttribute("aria-pressed", "true")
  },
}

/** Too few likes to show a number. */
export const NoCount: Story = {
  beforeEach: serve({ count: null, liked: true, signedIn: true }),
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "Like" })
    await waitFor(() => expect(button).toHaveAttribute("aria-pressed", "true"))
  },
}

/** Leads to Join, which comes back to the article. */
export const SignedOut: Story = {
  beforeEach: serve({ count: 12, liked: false, signedIn: false }),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("link", { name: "Like 12" }),
    ).toHaveAttribute("href", "/join?article=the-case-for-ranked-choice")
  },
}

export const DidNotSave: Story = {
  beforeEach: serve({ count: 12, liked: false, signedIn: true }, () =>
    Response.json({}, { status: 500 }),
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const button = await canvas.findByRole("button", { name: "Like 12" })
    await userEvent.click(button)
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("That didn't save"))
    await expect(button).toHaveAttribute("aria-pressed", "false")
  },
}

/** The article's actions bar: the count, shortened, sits over the icon. */
export const Icon: Story = {
  args: { variant: "icon" },
  beforeEach: serve({ count: 1234, liked: true, signedIn: true }),
  play: async ({ canvasElement }) => {
    const button = await within(canvasElement).findByRole("button", { name: "Like 1.2K" })
    await expect(button).toHaveTextContent("1.2K")
    const icon = button.querySelector("svg")!.getBoundingClientRect()
    const badge = button.querySelector("[data-slot=count-badge]")!.getBoundingClientRect()
    await expect(badge.left).toBeLessThan(icon.right)
    await expect(badge.bottom).toBeGreaterThan(icon.top)
  },
}

export const IconDidNotSave: Story = {
  args: { variant: "icon" },
  beforeEach: serve({ count: 12, liked: false, signedIn: true }, () =>
    Response.json({}, { status: 500 }),
  ),
  decorators: [
    (Story) => (
      <div className="flex justify-end">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(await canvas.findByRole("button", { name: "Like 12" }))
    await waitFor(() => expect(canvas.getByRole("status")).toHaveTextContent("That didn't save"))
  },
}
