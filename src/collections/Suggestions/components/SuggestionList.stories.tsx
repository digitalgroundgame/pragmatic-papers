import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import type { SuggestionMessage, SuggestionView } from "../view"
import { SuggestionList } from "./SuggestionList"

const meta = {
  title: "Admin/Articles/Suggestions",
  component: SuggestionList,
  decorators: [withPayloadAdminTheme],
  args: {
    canManage: true,
    suggestions: [],
    onSuggestion: fn(async () => null),
    onMessage: fn(async () => null),
    onFixed: fn(async (): Promise<string | null> => null),
  },
} satisfies Meta<typeof SuggestionList>

export default meta
type Story = StoryObj<typeof meta>

const editor = {
  name: "Edith Redpen",
  initials: "ER",
  avatarUrl: null,
  role: { key: "editor", label: "Editor", edits: true },
}
const writer = {
  name: "Teagan Wordsmith",
  initials: "TW",
  avatarUrl: "/square.svg",
  role: { key: "writer", label: "Staff writer", edits: false },
}

const suggestion: SuggestionView = {
  id: 1,
  status: "open",
  waitingOn: "writers",
  reasons: ["hero", "title"],
  note: "The headline doesn't say what the piece argues.",
  createdAt: "2026-12-25T12:00:00.000Z",
  suggestedBy: editor,
  messages: [],
}

const rounds: SuggestionMessage[] = [
  {
    kind: "ready",
    body: "New headline, and a hero from the archive.",
    by: writer,
    at: "2026-12-26T12:00:00.000Z",
  },
  {
    kind: "not-yet",
    body: "The headline works. The hero is blurry on a wide screen.",
    by: editor,
    at: "2026-12-27T12:00:00.000Z",
  },
  { kind: "ready", body: "Sharper one is in.", by: writer, at: "2026-12-28T12:00:00.000Z" },
]

const fixed = (id: number, reasons: SuggestionView["reasons"]): SuggestionView => ({
  ...suggestion,
  id,
  reasons,
  status: "fixed",
  fixedAt: "2026-12-24T12:00:00.000Z",
  messages: rounds.slice(0, 1),
})

/** None yet: the button opens the form, which needs a reason. */
export const NoneYet: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Suggest a change" }))
    const submit = canvas.getByRole("button", { name: "Send suggestion" })
    await expect(submit).toBeDisabled()
    await userEvent.click(canvas.getByRole("checkbox", { name: "Needs hero" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Fix title" }))
    await userEvent.type(canvas.getByRole("textbox"), "Try a question")
    await userEvent.click(submit)
    await expect(args.onSuggestion).toHaveBeenCalledWith(["hero", "title"], "Try a question")
  },
}

/** One suggestion: what it needs, who said so, and the button that closes it. */
export const Suggested: Story = {
  args: { suggestions: [suggestion] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    const card = canvas.getByRole("article", { name: "Needs hero, Fix title, open" })
    await expect(card).toHaveTextContent(/Edith RedpenDecember 25, 2026Suggested changes/)
    const icon = within(card).getByRole("img", { name: "Editor" })
    await userEvent.hover(icon)
    const name = within(card).getByText("Editor")
    await expect(name).toBeVisible()
    // Under its icon, not elsewhere on the page.
    const gap = name.getBoundingClientRect().top - icon.getBoundingClientRect().bottom
    await expect(Math.abs(gap)).toBeLessThan(20)
    await userEvent.click(canvas.getByRole("button", { name: "Mark fixed" }))
    await expect(args.onFixed).toHaveBeenCalledWith(1)
  },
}

/** As one of the article's writers, who answer the suggestion and leave closing it to an editor. */
export const ForItsWriter: Story = {
  args: { canManage: false, suggestions: [suggestion] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("button", { name: "Mark fixed" })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Ready for another look" }))
    await userEvent.type(canvas.getByRole("textbox", { name: /Reply/ }), "New headline")
    await userEvent.click(canvas.getByRole("button", { name: "Tell an editor" }))
    await expect(args.onMessage).toHaveBeenCalledWith(1, "New headline")
  },
}

/** A writer's own article with no suggestion: they can ask for help with it. */
export const AskingForHelp: Story = {
  args: { canManage: false },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Ask for help" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Needs copy edit" }))
    await userEvent.click(canvas.getByRole("button", { name: "Ask for help" }))
    await expect(args.onSuggestion).toHaveBeenCalledWith(["copy-edit"], "")
  },
}

/** Two rounds in: the editor closes it, or sends it back saying what's missing. */
export const Rounds: Story = {
  args: { suggestions: [{ ...suggestion, waitingOn: "editor", messages: rounds }] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("Sharper one is in.")).toBeVisible()
    const first = canvas.getByText("New headline, and a hero from the archive.")
    await expect(first).not.toBeVisible()
    await userEvent.click(canvas.getByText("2 earlier replies"))
    await expect(first).toBeVisible()
    await expect(first.closest("li")).toHaveTextContent(/Teagan WordsmithDecember 26, 2026/)
    await userEvent.click(canvas.getByRole("button", { name: "Not yet" }))
    const send = canvas.getByRole("button", { name: "Tell its writers" })
    await expect(send).toBeDisabled()
    await userEvent.type(canvas.getByRole("textbox"), "Credit the photo")
    await userEvent.click(send)
    await expect(args.onMessage).toHaveBeenCalledWith(1, "Credit the photo")
  },
}

/** Fixed requests take a line under the open ones, and open to show what was said. */
export const WithFixed: Story = {
  args: { suggestions: [suggestion, fixed(2, ["seo"]), fixed(3, ["copy-edit", "meta-image"])] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const line = canvas.getByText(/Needs SEO/, { selector: "summary" })
    await expect(line).not.toBeVisible()
    await userEvent.click(canvas.getByText("2 fixed"))
    await expect(line).toBeVisible()
    await expect(line).toHaveTextContent("Needs SEO, fixed December 24, 2026")
    const [said] = canvas.getAllByText("New headline, and a hero from the archive.")
    await expect(said).not.toBeVisible()
    await userEvent.click(line)
    await expect(said).toBeVisible()
  },
}

/** More than fits: the list scrolls, and the button to raise another stays below it. */
export const Scrolls: Story = {
  args: {
    suggestions: [
      { ...suggestion, waitingOn: "editor", messages: rounds },
      { ...suggestion, id: 2, reasons: ["seo"], messages: rounds.slice(0, 2) },
      { ...suggestion, id: 3, reasons: ["copy-edit"] },
      fixed(4, ["meta-image"]),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const list = canvas.getByRole("group", { name: "Requests" })
    await expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await expect(canvas.getByRole("button", { name: "Suggest a change" })).toBeVisible()
  },
}

/** Whoever raised it has since had their account deleted. */
export const RaisedByNobody: Story = {
  args: { suggestions: [{ ...suggestion, suggestedBy: null }] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Deleted account")).toBeInTheDocument()
  },
}

/** Marking it fixed failed. */
export const Failed: Story = {
  args: { suggestions: [suggestion], onFixed: fn(async () => "Couldn't save that. Try again.") },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Mark fixed" }))
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Try again")
  },
}
