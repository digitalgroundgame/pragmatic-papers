import type { Meta, StoryObj } from "@storybook/nextjs-vite"
import { expect, spyOn, within } from "storybook/test"

import { BetaFeaturesProvider } from "@/components/BetaBadge"
import { isolatedDocs } from "@/stories/isolatedDocs"

import { Join } from "."

/** Answers `/api/account`. */
const serve =
  (body: unknown, status = 200) =>
  () => {
    const fetchSpy = spyOn(window, "fetch").mockImplementation(async () =>
      Response.json(body, { status }),
    )
    return () => fetchSpy.mockRestore()
  }

/** Answers `/api/account` only when told to, and checks that nothing around the sign-in moves. */
const staysPut = (body: unknown, status: number, arrives: string): Story => {
  let answer: (() => void) | undefined
  return {
    beforeEach: () => {
      const fetchSpy = spyOn(window, "fetch").mockImplementation(
        () =>
          new Promise((resolve) => {
            answer = () => resolve(Response.json(body, { status }))
          }),
      )
      return () => fetchSpy.mockRestore()
    },
    play: async ({ canvasElement }) => {
      const canvas = within(canvasElement)
      const tops = () =>
        [
          canvas.getByRole("heading", { name: /Sign in/ }),
          canvas.getByRole("link", { name: "Privacy Policy" }),
          canvas.getByRole("link", { name: "Join our Discord" }),
        ].map((element) => element.getBoundingClientRect().top)
      await canvas.findByText("Loading sign-in…")
      await document.fonts.ready
      const before = tops()
      answer?.()
      await canvas.findByRole("link", { name: arrives })
      await expect(tops()).toEqual(before)
    },
  }
}

const signedOut = {
  message: "Sign in first.",
  providers: [
    { id: "destiny", label: "Destiny.gg" },
    { id: "google", label: "Google" },
    { id: "discord", label: "Discord" },
  ],
}

const meta = {
  title: "Components/Join",
  component: Join,
  parameters: { ...isolatedDocs("640px"), layout: "fullscreen" },
  args: {
    accounts: true,
    siteName: "The Pragmatic Papers",
    footer: {
      copyright: {
        type: "custom",
        url: "https://digitalgroundgame.org",
        label: "Digital Ground Game",
      },
      navItems: [
        { link: { type: "custom", url: "/about", label: "About" } },
        { link: { type: "custom", url: "/privacy-policy", label: "Privacy Policy" } },
        { link: { type: "custom", url: "/terms-of-use", label: "Terms of Use" } },
      ],
    },
  },
} satisfies Meta<typeof Join>

export default meta
type Story = StoryObj<typeof meta>

export const SignedOut: Story = {
  decorators: [
    (Story) => (
      <BetaFeaturesProvider features={{ sso: "Accounts are in beta." }}>
        <Story />
      </BetaFeaturesProvider>
    ),
  ],
  beforeEach: serve(signedOut, 401),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(
      await canvas.findByRole("button", { name: "Continue with Destiny.gg" }),
    ).toBeEnabled()
    // The words line up with the buttons under them, whatever sits beside them.
    const text = document.createRange()
    text.selectNodeContents(canvas.getByText("Sign in").firstChild!)
    const words = text.getBoundingClientRect()
    const button = canvas
      .getByRole("button", { name: "Continue with Destiny.gg" })
      .getBoundingClientRect()
    await expect(canvas.getByRole("button", { name: "Beta feature" })).toBeInTheDocument()
    await expect(
      Math.abs(words.left + words.width / 2 - (button.left + button.width / 2)),
    ).toBeLessThan(1)
    await expect(canvas.getByRole("link", { name: "Join our Discord" })).toHaveAttribute(
      "href",
      "https://discord.gg/digitalgroundgame",
    )
    await expect(canvas.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "href",
      "/privacy-policy",
    )
    await expect(canvas.getByRole("link", { name: "Terms of Use" })).toHaveAttribute(
      "href",
      "/terms-of-use",
    )
    await expect(canvas.queryByRole("link", { name: "About" })).not.toBeInTheDocument()
  },
}

export const SignedIn: Story = {
  beforeEach: serve({ name: "Ada Reader", email: null, managedInAdmin: false }),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(await canvas.findByRole("link", { name: "Go to your account" })).toHaveAttribute(
      "href",
      "/account",
    )
    await expect(canvas.queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument()
  },
}

export const ProvidersArriveLate: Story = staysPut(signedOut, 401, "Continue with email")

export const NoProvidersArriveLate: Story = staysPut(
  { ...signedOut, providers: [] },
  401,
  "Continue with email",
)

export const SignedInArrivesLate: Story = staysPut(
  { name: "Ada Reader", email: null, managedInAdmin: false },
  200,
  "Go to your account",
)

/** While readers can't make accounts, staff still sign in with email. */
export const StaffOnly: Story = {
  args: { accounts: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    await expect(canvas.getByRole("link", { name: "Continue with email" })).toHaveAttribute(
      "href",
      "/admin/login",
    )
    await expect(canvas.getByRole("link", { name: "Join our Discord" })).toBeInTheDocument()
    await expect(canvas.queryByRole("button", { name: /Continue with/ })).not.toBeInTheDocument()
  },
}

/** On a phone, the policies go on their own line under the copyright and the theme toggle. */
export const Phone: Story = {
  args: { accounts: false },
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const box = (element: HTMLElement) => element.getBoundingClientRect()
    const copyright = box(canvas.getByRole("link", { name: /Digital Ground Game/ }))
    const toggle = box(canvas.getByRole("button", { name: /theme/i }))
    const privacy = box(canvas.getByRole("link", { name: "Privacy Policy" }))
    const terms = box(canvas.getByRole("link", { name: "Terms of Use" }))
    await expect(toggle.left).toBeGreaterThanOrEqual(copyright.right)
    await expect(toggle.top).toBeLessThan(copyright.bottom)
    await expect(privacy.top).toBeGreaterThanOrEqual(toggle.bottom)
    await expect(terms.top).toBe(privacy.top)
  },
}
