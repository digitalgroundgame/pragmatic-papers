import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, spyOn, userEvent, waitFor, within } from "storybook/test"

import { authors, userFixture } from "@/stories/fixtures/docs"
import { feedSummary } from "@/stories/fixtures/feed"

import { FeedActionColumn } from "./FeedActionColumn"

const meta = {
  title: "Feed/FeedActionColumn",
  component: FeedActionColumn,
  globals: { theme: "dark" },
  args: { article: feedSummary() },
  decorators: [
    // The column as HeroPage places it: right-aligned in a phone-width hero's padding,
    // over the dark scrim that sits on the article's photo.
    (Story) => (
      <div className="from-brand/40 w-[360px] bg-gradient-to-br to-black">
        <div className="bg-gradient-to-t from-black/85 via-black/35 to-black/10 px-4 py-6">
          <div className="flex justify-end">
            <Story />
          </div>
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof FeedActionColumn>

export default meta
type Story = StoryObj<typeof meta>

/** The photo asks for an image as wide as the 38px avatar it fills. */
export const OneAuthor: Story = {
  play: async ({ canvasElement }) => {
    // The avatar shows its photo once it has loaded.
    await waitFor(() => expect(canvasElement.querySelector("img")).toHaveAttribute("sizes", "38px"))
  },
}

/** Several authors stack with an overlap; one without a photo shows initials. */
export const SeveralAuthors: Story = {
  args: { article: feedSummary({ authors }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("link")).toHaveLength(3)
    await expect(canvas.getByText("SO")).toBeInTheDocument()
  },
}

const sixAuthors = [
  ...authors,
  userFixture({ id: 4, name: "Lee Park", slug: "lee-park", profileImage: null }),
  userFixture({ id: 5, name: "Ana Souza", slug: "ana-souza" }),
  userFixture({ id: 6, name: "Max Weber", slug: "max-weber" }),
]

/** Past three authors, the rest are counted in a fourth circle at the bottom of the stack. */
export const MoreThanThreeAuthors: Story = {
  args: { article: feedSummary({ authors: sixAuthors }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getAllByRole("link")).toHaveLength(3)
    await expect(canvas.getByText("+3")).toBeVisible()
    await expect(canvas.getByText("3 more authors")).toBeInTheDocument()
  },
}

/** Share uses the native sheet where there is one. */
export const ShareNative: Story = {
  beforeEach: () => {
    const original = navigator.share
    const share = fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    return () => {
      Object.defineProperty(navigator, "share", { value: original, configurable: true })
    }
  },
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Share article" }))
    await expect(navigator.share).toHaveBeenCalledWith({
      title: args.article.title,
      url: expect.stringMatching(new RegExp(`/articles/${args.article.slug}$`)),
    })
  },
}

/** Without a share sheet (most desktops), it copies the article's link. */
export const ShareCopiesLink: Story = {
  beforeEach: () => {
    const original = navigator.share
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true })
    const writeText = spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    return () => {
      writeText.mockRestore()
      Object.defineProperty(navigator, "share", { value: original, configurable: true })
    }
  },
  play: async ({ args, canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Share article" }))
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`/articles/${args.article.slug}$`)),
    )
  },
}
