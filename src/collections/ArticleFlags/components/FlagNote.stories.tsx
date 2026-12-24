import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, fn, userEvent, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { FlagNote } from "./FlagNote"

const meta = {
  title: "Admin/Articles/Flag for work",
  component: FlagNote,
  decorators: [withPayloadAdminTheme],
  args: { canManage: true, flag: null, onFlag: fn(), onFixed: fn(), onReady: fn() },
} satisfies Meta<typeof FlagNote>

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

const flag = {
  id: 1,
  reasons: ["hero" as const, "title" as const],
  note: "The headline doesn't say what the piece argues.",
  createdAt: "2026-12-27T12:00:00.000Z",
  flaggedBy: editor,
}

/** Not flagged: the button opens the form, which needs a reason. */
export const NotFlagged: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Flag for work" }))
    const submit = canvas.getByRole("button", { name: "Flag article" })
    await expect(submit).toBeDisabled()
    await userEvent.click(canvas.getByRole("checkbox", { name: "Needs hero" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Fix title" }))
    await userEvent.type(canvas.getByRole("textbox"), "Try a question")
    await userEvent.click(submit)
    await expect(args.onFlag).toHaveBeenCalledWith(["hero", "title"], "Try a question")
  },
}

/** Flagged: what it needs, who said so, and the button that closes it. */
export const Flagged: Story = {
  args: { flag },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("Needs hero")).toBeInTheDocument()
    const card = canvas.getByRole("article", { name: "Needs work" })
    await expect(card).toHaveTextContent(/Edith RedpenEditorDecember 27, 2026/)
    await userEvent.click(canvas.getByRole("button", { name: "Mark fixed" }))
    await expect(args.onFixed).toHaveBeenCalledOnce()
  },
}

/** As one of the article's writers, who answer the flag and leave closing it to an editor. */
export const ForItsWriter: Story = {
  args: { canManage: false, flag },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await expect(canvas.queryByRole("button", { name: "Mark fixed" })).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole("button", { name: "Ready for another look" }))
    await userEvent.type(canvas.getByRole("textbox", { name: /Reply/ }), "New headline")
    await userEvent.click(canvas.getByRole("button", { name: "Tell an editor" }))
    await expect(args.onReady).toHaveBeenCalledWith("New headline")
  },
}

/** A writer's own article with no flag: they can ask for help with it. */
export const AskingForHelp: Story = {
  args: { canManage: false },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement)
    await userEvent.click(canvas.getByRole("button", { name: "Ask for help" }))
    await userEvent.click(canvas.getByRole("checkbox", { name: "Needs copy edit" }))
    await userEvent.click(canvas.getByRole("button", { name: "Ask for help" }))
    await expect(args.onFlag).toHaveBeenCalledWith(["copy-edit"], "")
  },
}

/** Its writer answered: the editor reads the reply and closes the flag. */
export const Answered: Story = {
  args: {
    flag: {
      ...flag,
      reply: "New headline, and a hero from the archive.",
      readyAt: "2026-12-28T12:00:00.000Z",
      readyBy: writer,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const answer = canvas.getByRole("article", { name: "Ready for another look" })
    await expect(answer).toHaveTextContent(/Teagan WordsmithStaff writerDecember 28, 2026/)
    await expect(canvas.getByRole("button", { name: "Mark fixed" })).toBeInTheDocument()
  },
}

/** Whoever raised it has since had their account deleted. */
export const RaisedByNobody: Story = {
  args: { flag: { ...flag, flaggedBy: null } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Deleted account")).toBeInTheDocument()
  },
}

/** Marking it fixed failed. */
export const Failed: Story = {
  args: { flag, error: "Couldn't save that. Try again." },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("alert")).toHaveTextContent("Try again")
  },
}
