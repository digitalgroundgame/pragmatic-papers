import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { InvitePage } from "./InvitePage"

const writer = {
  value: "writer",
  label: "Writer",
  description: "Write articles and send them to the editors, who publish them.",
}

const page = {
  siteName: "The Pragmatic Papers",
  action: "/api/invites/accept",
  loginHref: "/admin/login?redirect=%2Fadmin%2Fjoin%2Fwriter%2Fabc",
}

const open = { ...page, kind: "open", token: "abc", role: writer } as const

const meta = {
  title: "Admin/InvitePage",
  component: InvitePage,
} satisfies Meta<typeof InvitePage>

export default meta
type Story = StoryObj<typeof meta>

export const CreateAccount: Story = {
  args: open,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      canvas.getByRole("heading", { name: "Join The Pragmatic Papers as a writer" }),
    ).toBeInTheDocument()
    await expect(canvas.getByLabelText("Password")).toHaveAttribute("minlength", "12")
    await expect(canvas.getByRole("button", { name: "Create account" })).toBeInTheDocument()
    await expect(canvas.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      expect.stringContaining("redirect="),
    )
  },
}

export const LockedToAnEmail: Story = {
  args: {
    ...open,
    role: {
      value: "editor",
      label: "Editor",
      description: "Edit, publish and schedule articles and volumes, and moderate comments.",
    },
    email: "new.editor@example.com",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { name: /as an editor/ })).toBeInTheDocument()
    const email = canvas.getByLabelText("Email")
    await expect(email).toHaveValue("new.editor@example.com")
    await expect(email).toHaveAttribute("readonly")
  },
}

export const SignedIn: Story = {
  args: { ...open, signedInAs: { name: "Pat Reader", email: "pat@example.com" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("button", { name: "Accept invite" })).toBeInTheDocument()
    await expect(canvas.queryByLabelText("Password")).not.toBeInTheDocument()
    await expect(canvas.getByText(/adds the writer role/)).toBeInTheDocument()
  },
}

export const WithError: Story = {
  args: {
    ...open,
    error: "Choose a password of at least 12 characters.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByText("Couldn't accept the invite")).toBeInTheDocument()
  },
}

export const Closed: Story = {
  args: {
    ...page,
    kind: "closed",
    message: "This invite has expired. Ask whoever sent it for a new one.",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("heading", { name: "Invite unavailable" })).toBeInTheDocument()
    await expect(canvas.queryByRole("button")).not.toBeInTheDocument()
  },
}
