import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { ClientThemeProvider, useTheme } from "@wrksz/themes/client"
import { useEffect, useEffectEvent } from "react"
import { useGlobals } from "storybook/preview-api"
import { expect, screen, userEvent, waitFor, within } from "storybook/test"

import { ModeToggle, type Theme } from "./ModeToggle"
import { LazyModeToggle } from "./ModeToggleAnalytics.lazy"

/** Keeps the toggle's theme and the toolbar's theme switch in step, whichever one changes. */
function FollowToolbar({
  toolbarTheme,
  setToolbarTheme,
}: {
  toolbarTheme: Theme
  setToolbarTheme: (theme: Theme) => void
}): null {
  const { resolvedTheme, setTheme } = useTheme()

  // Each side only reacts to its own change: a toolbar change reaches the toggle, and a
  // toggle change reaches the toolbar.
  const toToggle = useEffectEvent(() => {
    if (resolvedTheme && resolvedTheme !== toolbarTheme) setTheme(toolbarTheme)
  })
  const toToolbar = useEffectEvent(() => {
    if (resolvedTheme && resolvedTheme !== toolbarTheme) setToolbarTheme(resolvedTheme)
  })
  useEffect(() => toToggle(), [toolbarTheme])
  useEffect(() => toToolbar(), [resolvedTheme])

  return null
}

const meta = {
  title: "Components/ModeToggle",
  component: ModeToggle,
  // The preview's provider forces the toolbar's theme, which would ignore the
  // toggle. This one lets the toggle switch it, and keeps the toolbar in step.
  parameters: { ownThemeProvider: true },
  decorators: [
    (Story) => {
      const [{ theme }, updateGlobals] = useGlobals()
      const toolbarTheme: Theme = theme || "light"
      return (
        <ClientThemeProvider attribute="class" defaultTheme={toolbarTheme} storage="none">
          <FollowToolbar
            toolbarTheme={toolbarTheme}
            setToolbarTheme={(next) => updateGlobals({ theme: next })}
          />
          <Story />
        </ClientThemeProvider>
      )
    },
  ],
} satisfies Meta<typeof ModeToggle>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Toggle theme" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Dark" }))
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"))
    // The closing menu stays mounted, with pointer events off, while it animates
    // out. Wait for it to go, or the next lookup can find its "Light" item.
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())

    await userEvent.click(within(canvasElement).getByRole("button", { name: "Toggle theme" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Light" }))
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"))
    // The menu stays mounted while it animates out; let it go before the axe check runs.
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())
  },
}

/** The labeled button in the mobile settings sheet, in dark mode, where the moon shows. */
export const LabeledDark: Story = {
  args: { showLabel: true },
  // The docs page renders every story in one document, so this story's dark
  // theme would switch every other story there to dark too.
  tags: ["!autodocs"],
  globals: { theme: "dark" },
  decorators: [
    (Story) => (
      <div className="w-80">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "Toggle theme" })
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"))

    // The moon sits beside the label, not on top of it.
    const label = within(button).getByText("Toggle theme").getBoundingClientRect()
    const moon = button.querySelector(".lucide-moon")!.getBoundingClientRect()
    await expect(moon.right).toBeLessThanOrEqual(label.left)
  },
}

/**
 * How the header and footer render it: the button alone until the reader reaches for it, then
 * the menu. The click that loads the menu also opens it.
 */
export const LoadsOnFirstClick: Story = {
  render: (args) => <LazyModeToggle showLabel={args.showLabel} location="storybook" />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Toggle theme" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Dark" }))
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"))
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Toggle theme" }))
    await userEvent.click(await screen.findByRole("menuitem", { name: "Light" }))
    await waitFor(() => expect(document.documentElement).not.toHaveClass("dark"))
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())
  },
}

/** By keyboard: focus loads the menu and stays on the button, and Enter opens it. */
export const LoadsOnFocus: Story = {
  render: (args) => <LazyModeToggle showLabel={args.showLabel} location="storybook" />,
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    const button = within(canvasElement).getByRole("button", { name: "Toggle theme" })
    // The real trigger has replaced the placeholder, and has focus.
    await waitFor(() => expect(button).not.toBeInTheDocument())
    const trigger = within(canvasElement).getByRole("button", { name: "Toggle theme" })
    await expect(trigger).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expect(await screen.findByRole("menu")).toBeInTheDocument()
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())
    await expect(trigger).toHaveFocus()
  },
}

/**
 * A mouse click as the browser sends it. `userEvent.click` focuses the button with a plain
 * `focus()`, which scrolls a control under the page's `scroll-padding-top` into view where a real
 * click never does, so it can't tell whether the page moved.
 */
function mouseClick(target: Element): void {
  const init = { bubbles: true, cancelable: true, composed: true, button: 0, pointerType: "mouse" }
  target.dispatchEvent(new PointerEvent("pointerover", init))
  target.dispatchEvent(new PointerEvent("pointerdown", init))
  target.dispatchEvent(new PointerEvent("pointerup", init))
  target.dispatchEvent(new PointerEvent("click", { ...init, detail: 1 }))
}

/**
 * Scrolled down the page, the first click on the header's toggle opens the menu where the reader
 * is. The menu loads on that click, and the click replays on the real trigger; replayed as a
 * keyboard press, it focused the first item and scrolled the page up.
 */
export const FirstClickKeepsScroll: Story = {
  render: (args) => (
    <div>
      <header className="bg-background sticky top-0 z-50 border-b p-3">
        <LazyModeToggle showLabel={args.showLabel} location="storybook" />
      </header>
      <div className="h-[300vh]" />
    </div>
  ),
  play: async ({ canvasElement }) => {
    window.scrollTo({ top: 1000, behavior: "instant" })
    const before = window.scrollY
    await expect(before).toBeGreaterThan(0)
    mouseClick(within(canvasElement).getByRole("button", { name: "Toggle theme" }))
    await expect(await screen.findByRole("menu")).toBeInTheDocument()
    // A smooth scroll would still be moving: give it time to show.
    await new Promise((resolve) => setTimeout(resolve, 300))
    await expect(window.scrollY).toBe(before)
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument())
    window.scrollTo({ top: 0, behavior: "instant" })
  },
}
