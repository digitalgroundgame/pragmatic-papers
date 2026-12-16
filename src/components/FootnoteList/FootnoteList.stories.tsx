import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, userEvent, waitFor, within } from "storybook/test"

import { FootnoteList } from "."

// Whether the browser draws an element. jest-dom's toBeVisible counts any `hidden` ancestor as
// invisible, but wider screens show their preview's sources despite `hidden="until-found"`.
const shown = (root: HTMLElement, id: string): boolean =>
  root.querySelector<HTMLElement>(`#${id}`)?.checkVisibility() ?? false

const manyFootnotes = Array.from({ length: 12 }, (_, i) => ({
  index: i + 1,
  note: `Senate roll call vote ${101 + i}, 119th Congress, first session.`,
  attributionEnabled: i % 3 === 0,
  link: { type: "custom" as const, url: `https://www.senate.gov/votes/${101 + i}` },
}))

// Source 1 is cited three times in the text, source 4 twice, the rest once.
const manyCitations = Object.fromEntries(
  manyFootnotes.map(({ index }) => [
    index,
    index === 1
      ? ["footnote-ref-1", "footnote-ref-1b", "footnote-ref-1c"]
      : index === 4
        ? ["footnote-ref-4", "footnote-ref-4b"]
        : [`footnote-ref-${index}`],
  ]),
)

const meta = {
  title: "Components/FootnoteList",
  component: FootnoteList,
  args: {
    footnotes: [
      {
        index: 1,
        note: "Certified results, Jackson County Board of Election Commissioners.",
        attributionEnabled: true,
        link: { type: "custom", url: "https://example.com/results" },
      },
      {
        index: 2,
        note: "Turnout is ballots cast over registered voters on election day.",
        attributionEnabled: false,
      },
      {
        index: 3,
        note: "Interview with the county clerk, January 2026.",
        attributionEnabled: true,
        link: { type: "custom", url: "https://example.com/interview", newTab: true },
      },
    ],
  },
} satisfies Meta<typeof FootnoteList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const note = canvasElement.querySelector("#footnote-2")
    await expect(note).toHaveTextContent(/ballots cast over registered voters/)
    await expect(within(canvasElement).getAllByRole("link")).toHaveLength(2)
  },
}

// The article page sets its column with `mx-auto` inside a flex column, so the column
// is as wide as its content's narrowest unbreakable run. A URL that only breaks under
// `overflow-wrap: break-word` still counts as one run there and widens the page.
export const LongLinkOnMobile: Story = {
  args: {
    footnotes: [
      {
        index: 1,
        note: "Wikipedia, International Emergency Economic Powers Act",
        attributionEnabled: true,
        link: {
          type: "custom",
          url: "https://en.wikipedia.org/wiki/International_Emergency_Economic_Powers_Act_of_1977_and_its_amendments",
        },
      },
    ],
  },
  decorators: [
    (Story) => (
      <div data-testid="page" className="flex w-[320px] flex-col">
        <div data-testid="column" className="mx-auto max-w-2xl">
          <Story />
        </div>
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const page = within(canvasElement).getByTestId("page")
    const column = within(canvasElement).getByTestId("column")
    await expect(column.getBoundingClientRect().width).toBeLessThanOrEqual(
      page.getBoundingClientRect().width,
    )
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth)
  },
}

// Past the first six (four on phones), the sources wait behind a toggle; they stay in
// the page, so a link to one opens the list.
export const LongList: Story = {
  args: { footnotes: manyFootnotes, citations: manyCitations },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const toggle = canvas.getByRole("button", { name: "Show all 12 sources" })
    await expect(toggle).toHaveAttribute("aria-expanded", "false")
    await expect(shown(canvasElement, "footnote-6")).toBe(true)
    await expect(shown(canvasElement, "footnote-7")).toBe(false)

    await userEvent.click(toggle)
    await expect(toggle).toHaveAttribute("aria-expanded", "true")
    await expect(toggle).toHaveTextContent("Show fewer sources")
    await waitFor(() => expect(shown(canvasElement, "footnote-12")).toBe(true))

    await userEvent.keyboard("{Enter}")
    await expect(toggle).toHaveAttribute("aria-expanded", "false")
  },
}

export const LongListOpenedFromText: Story = {
  args: { footnotes: manyFootnotes },
  decorators: [
    (Story) => (
      <div className="space-y-6">
        <p>
          The vote failed
          <sup>
            {/* The test runner's frame reloads on a hash navigation, so the link stays put. */}
            <a href="#footnote-9" onClick={(event) => event.preventDefault()}>
              [9]
            </a>
          </sup>
          .
        </p>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("link", { name: "[9]" }))
    await expect(canvas.getByRole("button", { name: /sources/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    )
    await waitFor(() => expect(shown(canvasElement, "footnote-9")).toBe(true))
  },
}

export const LongListOnPhone: Story = {
  args: { footnotes: manyFootnotes, citations: manyCitations },
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const toggle = within(canvasElement).getByRole("button", { name: "Show all 12 sources" })
    await expect(shown(canvasElement, "footnote-4")).toBe(true)
    await expect(shown(canvasElement, "footnote-5")).toBe(false)

    await userEvent.click(toggle)
    await waitFor(() => expect(shown(canvasElement, "footnote-5")).toBe(true))
    await waitFor(() => expect(shown(canvasElement, "footnote-12")).toBe(true))
  },
}

// Seven sources: wider screens show them all, so only phones get the toggle.
export const ShortForWideScreens: Story = {
  args: { footnotes: manyFootnotes.slice(0, 7) },
  play: async ({ canvasElement }) => {
    await expect(shown(canvasElement, "footnote-7")).toBe(true)
    // display: none leaves it out of the accessibility tree.
    await expect(within(canvasElement).queryByRole("button")).not.toBeInTheDocument()
  },
}

// Each source's number goes back to where it's cited; one cited more than once gets a
// letter per citation.
export const LinksBack: Story = {
  args: { footnotes: manyFootnotes.slice(0, 5), citations: manyCitations },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole("link", { name: "Back to footnote 2 in the text" }),
    ).toHaveAttribute("href", "#footnote-ref-2")
    await expect(
      canvas.getByRole("link", { name: "Back to citation c of footnote 1" }),
    ).toHaveAttribute("href", "#footnote-ref-1c")
    await expect(canvas.getAllByRole("link", { name: "senate.gov" })).toHaveLength(2)
  },
}
