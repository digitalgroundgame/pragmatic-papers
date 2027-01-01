import { render, screen } from "@testing-library/react"
import type { AdminViewServerProps, PayloadRequest } from "payload"
import React from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { InviteView } from "../components/InviteView"
import { invitePageProps } from "../components/invitePageProps"
import { CUSTOM_KEY } from "../config"
import type { InviteDoc, ResolvedInvitesConfig } from "../types"

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`)
  },
}))

vi.mock("@payloadcms/next/templates", () => ({
  MinimalTemplate: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="minimal">{children}</div>
  ),
}))

const TOKEN = "t".repeat(43)
const enabled = vi.fn()
const currentUser = vi.fn()

const invitesConfig = {
  roles: [
    { value: "writer", label: "Writer", description: "Write articles." },
    { value: "editor", label: "Editor", description: "Edit articles." },
  ],
  siteName: async () => "The Site",
  enabled,
  currentUser,
} as unknown as ResolvedInvitesConfig

let invite: InviteDoc | null
const find = vi.fn(async () => ({ docs: invite ? [invite] : [] }))

const requestWith = (custom: Record<string, unknown> = { [CUSTOM_KEY]: invitesConfig }) =>
  ({
    payload: { config: { routes: { admin: "/admin", api: "/api" }, custom }, find },
  }) as unknown as PayloadRequest

const segments = (role = "writer", token = TOKEN) => ["join", role, token]

beforeEach(() => {
  vi.clearAllMocks()
  enabled.mockResolvedValue(true)
  currentUser.mockResolvedValue(null)
  invite = {
    id: 1,
    role: "writer",
    token: TOKEN,
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  }
})

describe("invitePageProps", () => {
  it("shows an open invite's role and form, with a sign-in link back to it", async () => {
    expect(await invitePageProps(requestWith(), segments(), undefined)).toEqual({
      kind: "open",
      siteName: "The Site",
      action: "/api/invites/accept",
      loginHref: `/admin/login?redirect=${encodeURIComponent(`/admin/join/writer/${TOKEN}`)}`,
      token: TOKEN,
      role: invitesConfig.roles[0],
      email: null,
      signedInAs: null,
      error: null,
    })
  })

  it("names who's signed in, the locked email, and a known error", async () => {
    invite = { ...invite!, email: "pat@example.com" }
    currentUser.mockResolvedValue({ id: 9, name: "Pat", email: "pat@example.com" })
    expect(await invitePageProps(requestWith(), segments(), "weak-password")).toMatchObject({
      email: "pat@example.com",
      signedInAs: { name: "Pat", email: "pat@example.com" },
      error: expect.stringMatching(/at least 12/),
    })
    expect(await invitePageProps(requestWith(), segments(), "<script>")).toMatchObject({
      error: null,
    })
  })

  it("is closed without the plugin, while switched off, or for a bad link", async () => {
    const closed = { kind: "closed", message: expect.stringMatching(/isn't valid/) }
    expect(await invitePageProps(requestWith({}), segments(), undefined)).toMatchObject({
      ...closed,
      siteName: "",
    })
    enabled.mockResolvedValueOnce(false)
    expect(await invitePageProps(requestWith(), segments(), undefined)).toMatchObject(closed)
    expect(
      await invitePageProps(requestWith(), segments("writer", "short"), undefined),
    ).toMatchObject(closed)
    expect(await invitePageProps(requestWith(), [...segments(), "extra"], undefined)).toMatchObject(
      closed,
    )
    invite = null
    expect(await invitePageProps(requestWith(), segments(), undefined)).toMatchObject(closed)
    invite = { id: 2, role: "owner", token: TOKEN, expiresAt: "2999-01-01T00:00:00Z" }
    expect(await invitePageProps(requestWith(), segments("owner"), undefined)).toMatchObject(closed)
  })

  it("says why a used, revoked or expired invite can't be used", async () => {
    invite = { ...invite!, acceptedAt: "2026-12-01T00:00:00Z" }
    expect(await invitePageProps(requestWith(), segments(), undefined)).toMatchObject({
      kind: "closed",
      message: expect.stringMatching(/already been used/),
    })
  })

  it("sends a link with the wrong role to the invite's own page", async () => {
    await expect(invitePageProps(requestWith(), segments("editor"), undefined)).rejects.toThrow(
      `redirect:/admin/join/writer/${TOKEN}`,
    )
  })

  it("builds paths for an admin mounted at the root", async () => {
    const req = requestWith()
    req.payload.config.routes.admin = "/"
    expect(await invitePageProps(req, segments(), undefined)).toMatchObject({
      loginHref: `/login?redirect=${encodeURIComponent(`/join/writer/${TOKEN}`)}`,
    })
  })
})

describe("InviteView", () => {
  const view = (params: AdminViewServerProps["params"], searchParams = {}) =>
    InviteView({
      initPageResult: { req: requestWith() },
      params,
      searchParams,
    } as unknown as AdminViewServerProps)

  it("renders the invite page in the minimal frame", async () => {
    render(await view({ segments: segments() }, { error: "expired" }))
    expect(screen.getByTestId("minimal")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Join The Site as a writer" })).toBeInTheDocument()
    expect(screen.getByText(/has expired/)).toBeInTheDocument()
  })

  it("treats a path without segments as a bad link", async () => {
    render(await view(undefined))
    expect(screen.getByRole("heading", { name: "Invite unavailable" })).toBeInTheDocument()
    expect(find).not.toHaveBeenCalled()
  })
})
