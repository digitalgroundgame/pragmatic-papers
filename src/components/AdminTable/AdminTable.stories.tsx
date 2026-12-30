import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { withPayloadAdminTheme } from "@/stories/payloadAdminTheme"

import { AdminMuted, AdminTable } from "./index"

const meta = {
  title: "Admin/AdminTable",
  component: AdminTable,
  decorators: [withPayloadAdminTheme],
  args: {
    caption: "Recent campaigns",
    children: (
      <>
        <thead>
          <tr>
            <th scope="col">Campaign</th>
            <th scope="col">Status</th>
            <th scope="col" className="admin-table__numeric">
              Sent
            </th>
          </tr>
        </thead>
        <tbody>
          {(
            [
              ["Volume 41, Friday", "finished", 1204],
              ["Volume 40, Friday", "finished", 1188],
              ["Senate math explainer", "running", 312],
            ] as const
          ).map(([name, status, sent]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>
                <AdminMuted>{status}</AdminMuted>
              </td>
              <td className="admin-table__numeric">{sent.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </>
    ),
  },
} satisfies Meta<typeof AdminTable>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const table = within(canvasElement).getByRole("table", { name: "Recent campaigns" })
    await expect(within(table).getAllByRole("row")).toHaveLength(4)
  },
}

export const Condensed: Story = { args: { condensed: true } }
