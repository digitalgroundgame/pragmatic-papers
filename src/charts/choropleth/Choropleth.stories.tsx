import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, within } from "storybook/test"

import { Choropleth } from "./Choropleth"
import { choroplethExample } from "./data"

const meta = {
  title: "Charts/Choropleth",
  component: Choropleth,
  args: { data: choroplethExample },
} satisfies Meta<typeof Choropleth>

export default meta
type Story = StoryObj<typeof meta>

/** The registry's example: data alone, with no block around it. */
export const Example: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByLabelText("District 1: D+34.0")).toBeInTheDocument()
    await expect(canvas.getByRole("link", { name: "Example data" })).toBeInTheDocument()
  },
}

/** No color scale: each region has the color its data gives it, and there's no legend. */
export const PerRegion: Story = {
  args: {
    data: {
      ...choroplethExample,
      colorScale: "perRegion",
      maps: [
        {
          ...choroplethExample.maps[0],
          regions: [
            { regionId: "D-1", label: "District 1", color: "#6d28d9" },
            { regionId: "D-4", label: "District 4", color: "#0f766e" },
          ],
        },
      ],
    },
  },
}
