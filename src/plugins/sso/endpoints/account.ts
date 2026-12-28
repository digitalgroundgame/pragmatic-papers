import type { CollectionSlug, Endpoint, PayloadHandler, PayloadRequest } from "payload"

import { configuredProviders } from "../auth"
import { ACCOUNT_ENDPOINT_PATH, PROVIDER_LABELS } from "../constants"
import { isPlaceholderEmail } from "../placeholderEmail"
import { signedInUser } from "../session"
import type { ResolvedSsoConfig, SignInProvider } from "../types"

/** The longest display name, in characters. */
export const MAX_NAME_LENGTH = 60

const notFound = () => Response.json({ message: "Not Found" }, { status: 404 })
const unauthorized = () => Response.json({ message: "Sign in first." }, { status: 401 })

/** What the account page shows about the signed-in user. */
export interface AccountSummary {
  name: string
  /** Null for a member with only a placeholder (they signed up with Destiny.gg). */
  email: string | null
  /** Their picture's URL. */
  image: string | null
  /** When their account was made, as an ISO date. */
  joinedAt: string | null
  /** What they do here, for staff. */
  role: string | null
  /**
   * The site's own settings (`accountFields`), by field; null for one never set, or set to
   * something they can no longer pick.
   */
  settings: Record<string, string | null>
  /** What they can pick for each setting. */
  choices: Record<string, readonly string[]>
  /** Their account is managed in the admin, where staff also delete it. */
  managedInAdmin: boolean
}

/** What someone signed out gets instead, with a 401. */
export interface SignedOutAccount {
  message: string
  /**
   * Sent from here because the page can be rendered by a server without the providers'
   * credentials (the Cloudflare Worker), which can't tell which are configured.
   */
  providers: SignInProvider[]
}

/** Whether a cross-site page sent this. A browser always names the page's origin on a write. */
function isCrossSite(req: PayloadRequest, config: ResolvedSsoConfig): boolean {
  const origin = req.headers.get("origin")
  return !origin || origin !== new URL(config.baseURL()).origin
}

/** A display name as typed, tidied, or why it can't be saved. */
export function normalizeName(
  raw: unknown,
): { ok: true; name: string } | { ok: false; message: string } {
  if (typeof raw !== "string") return { ok: false, message: "Enter a name." }
  const name = raw
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!name) return { ok: false, message: "Enter a name." }
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, message: `Names can be at most ${MAX_NAME_LENGTH} characters.` }
  }
  return { ok: true, name }
}

/**
 * The site's account page for whoever is signed in, members included (Payload doesn't know
 * them, so its own `/api/users/me` can't): read it, change the display name and settings, and, for members,
 * delete the account. Staff manage theirs in the admin.
 */
export function accountEndpoints(config: ResolvedSsoConfig): Endpoint[] {
  async function signedIn(req: PayloadRequest) {
    if (!(await config.enabled({ payload: req.payload }))) return notFound()
    return (await signedInUser(req, config)) ?? unauthorized()
  }

  const text = (value: unknown) => (typeof value === "string" && value ? value : null)

  const choicesFor = (user: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(config.accountFields).map(([field, values]) => [field, values(user)]),
    )

  const settingsOf = (user: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(choicesFor(user)).map(([field, values]) => {
        const value = text(user[field])
        return [field, value !== null && values.includes(value) ? value : null]
      }),
    )

  const summary = (user: Record<string, unknown>): AccountSummary => ({
    name: typeof user.name === "string" ? user.name : "",
    email: typeof user.email === "string" && !isPlaceholderEmail(user.email) ? user.email : null,
    image: text(user.avatarUrl),
    joinedAt: text(user.createdAt),
    role: config.roleLabel(user),
    settings: settingsOf(user),
    choices: choicesFor(user),
    managedInAdmin: config.isPayloadUser(user),
  })

  const signInProviders =
    config.signInProviders ??
    (() => configuredProviders(config).map((id) => ({ id, label: PROVIDER_LABELS[id] })))

  const get: PayloadHandler = async (req) => {
    if (!(await config.enabled({ payload: req.payload }))) return notFound()
    const user = await signedInUser(req, config)
    if (!user) {
      const body: SignedOutAccount = { message: "Sign in first.", providers: signInProviders() }
      return Response.json(body, { status: 401 })
    }
    return Response.json(summary(user))
  }

  const patch: PayloadHandler = async (req) => {
    const user = await signedIn(req)
    if (user instanceof Response) return user
    if (isCrossSite(req, config)) return Response.json({ message: "Forbidden" }, { status: 403 })

    const json = (await req.json?.().catch(() => null)) as Record<string, unknown> | null
    const data: Record<string, string> = {}
    for (const [field, values] of Object.entries(choicesFor(user))) {
      const value = json?.[field]
      if (value === undefined) continue
      if (typeof value !== "string" || !values.includes(value)) {
        return Response.json({ message: "That isn't one of the choices." }, { status: 400 })
      }
      data[field] = value
    }
    // A request with no settings is a rename, so one with neither is told to enter a name.
    if (json?.name !== undefined || Object.keys(data).length === 0) {
      const name = normalizeName(json?.name)
      if (!name.ok) return Response.json({ message: name.message }, { status: 400 })
      data.name = name.name
    }

    const updated = await req.payload.update({
      collection: config.usersSlug as CollectionSlug,
      id: user.id,
      data: data as never,
      // No public page shows the settings.
      context: { disableRevalidate: data.name === undefined },
      overrideAccess: true,
      req,
    })
    return Response.json(summary(updated as unknown as Record<string, unknown>))
  }

  const remove: PayloadHandler = async (req) => {
    const user = await signedIn(req)
    if (user instanceof Response) return user
    if (isCrossSite(req, config)) return Response.json({ message: "Forbidden" }, { status: 403 })
    if (config.isPayloadUser(user)) {
      return Response.json({ message: "Staff accounts are deleted by an admin." }, { status: 403 })
    }

    // Its sessions and linked sign-ins go with it (their foreign keys cascade).
    await req.payload.delete({
      collection: config.usersSlug as CollectionSlug,
      id: user.id,
      overrideAccess: true,
      req,
    })

    const secure = config.baseURL().startsWith("https://")
    const headers = new Headers()
    for (const name of [config.cookieName, config.payloadUserCookie]) {
      headers.append(
        "Set-Cookie",
        `${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
      )
    }
    headers.append(
      "Set-Cookie",
      `${config.signedInCookie}=; Path=/; Max-Age=0; SameSite=Lax${secure ? "; Secure" : ""}`,
    )
    return Response.json({ ok: true }, { headers })
  }

  return [
    { path: ACCOUNT_ENDPOINT_PATH, method: "get", handler: get },
    { path: ACCOUNT_ENDPOINT_PATH, method: "patch", handler: patch },
    { path: ACCOUNT_ENDPOINT_PATH, method: "delete", handler: remove },
  ]
}
