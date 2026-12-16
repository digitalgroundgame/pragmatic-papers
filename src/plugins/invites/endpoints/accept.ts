import { sql, type PostgresAdapter } from "@payloadcms/db-postgres"
import {
  commitTransaction,
  initTransaction,
  killTransaction,
  type CollectionSlug,
  type Endpoint,
  type PayloadRequest,
} from "payload"
import { generatePayloadCookie } from "payload/shared"

import {
  ACCEPT_PATH,
  type AcceptError,
  INVITES_SLUG,
  inviteState,
  isTokenShaped,
  joinPath,
  MIN_PASSWORD_LENGTH,
  rolesAfterAccepting,
  rolesOf,
  sameEmail,
} from "../state"
import type { InviteDoc, InviteUser, ResolvedInvitesConfig } from "../types"

const noStore = { "Cache-Control": "private, no-store" }

const seeOther = (location: string, headers: Record<string, string> = {}) =>
  new Response(null, { status: 303, headers: { ...noStore, ...headers, Location: location } })

const field = (form: FormData, name: string): string => {
  const value = form.get(name)
  return typeof value === "string" ? value.trim() : ""
}

/** A form posted from another site: a browser always names the page's origin on a POST. */
function isCrossSite(req: PayloadRequest, config: ResolvedInvitesConfig): boolean {
  const origin = req.headers.get("origin")
  return !origin || origin !== new URL(config.baseURL()).origin
}

/**
 * Runs `accept` in a transaction holding a Postgres advisory lock on the invite, so two people
 * opening the same link at once can't both use it: the second waits, then finds it accepted.
 * A refusal (an `AcceptError`) and an error both roll back.
 */
async function oneAtATime<T>(
  req: PayloadRequest,
  inviteId: number | string,
  accept: () => Promise<T | AcceptError>,
): Promise<T | AcceptError> {
  const ownsTransaction = await initTransaction(req)
  try {
    const transactionID = await req.transactionID
    const session =
      transactionID === undefined
        ? undefined
        : (req.payload.db as unknown as PostgresAdapter).sessions[String(transactionID)]
    if (!session) throw new Error("Accepting an invite needs a database transaction.")
    await session.db.execute(
      sql`select pg_advisory_xact_lock(hashtext('invites:accept'), hashtext(${String(inviteId)}))`,
    )
    const result = await accept()
    if (ownsTransaction) {
      if (typeof result === "string") await killTransaction(req)
      else await commitTransaction(req)
    }
    return result
  } catch (error) {
    if (ownsTransaction) await killTransaction(req)
    throw error
  }
}

async function findInvite(req: PayloadRequest, token: string): Promise<InviteDoc | null> {
  const { docs } = await req.payload.find({
    collection: INVITES_SLUG as CollectionSlug,
    where: { token: { equals: token } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return (docs[0] as unknown as InviteDoc | undefined) ?? null
}

async function markAccepted(req: PayloadRequest, invite: InviteDoc, userId: number | string) {
  await req.payload.update({
    collection: INVITES_SLUG as CollectionSlug,
    id: invite.id,
    data: { acceptedAt: new Date().toISOString(), acceptedBy: userId } as never,
    overrideAccess: true,
    depth: 0,
    req,
  })
}

/**
 * Re-reads the invite under the lock and says why it can't be used, if it can't. An invite
 * whose maker has since lost the right to make it (or is gone) counts as withdrawn.
 */
async function stillOpen(
  req: PayloadRequest,
  config: ResolvedInvitesConfig,
  invite: InviteDoc,
): Promise<AcceptError | null> {
  const fresh = await findInvite(req, invite.token)
  if (!fresh) return "invalid"
  const state = inviteState(fresh)
  if (state !== "open") return state
  const makerId = typeof fresh.createdBy === "object" ? fresh.createdBy?.id : fresh.createdBy
  if (makerId === undefined || makerId === null) return "revoked"
  const maker = await req.payload.findByID({
    collection: config.usersSlug,
    id: makerId,
    depth: 0,
    overrideAccess: true,
    disableErrors: true,
    req,
  })
  return maker && config.canInvite(maker as unknown as InviteUser, fresh.role) ? null : "revoked"
}

/** Makes the account the invite is for, and signs them in: returns their session cookie. */
async function createAccount(
  req: PayloadRequest,
  config: ResolvedInvitesConfig,
  invite: InviteDoc,
  form: FormData,
): Promise<{ cookie: string } | AcceptError> {
  const name = field(form, "name")
  const email = field(form, "email").toLowerCase()
  const password = typeof form.get("password") === "string" ? (form.get("password") as string) : ""
  if (!name || !email || !password) return "missing-fields"
  if (password.length < MIN_PASSWORD_LENGTH) return "weak-password"
  if (invite.email && !sameEmail(invite.email, email)) return "email-mismatch"

  return oneAtATime(req, invite.id, async () => {
    const closed = await stillOpen(req, config, invite)
    if (closed) return closed
    const { totalDocs } = await req.payload.count({
      collection: config.usersSlug,
      where: { email: { equals: email } },
      overrideAccess: true,
      req,
    })
    if (totalDocs > 0) return "email-taken"

    const user = await req.payload.create({
      collection: config.usersSlug,
      data: { name, email, password, [config.rolesField]: [invite.role] } as never,
      overrideAccess: true,
      depth: 0,
      req,
    })
    await markAccepted(req, invite, user.id)
    const { token } = await req.payload.login({
      collection: config.usersSlug,
      data: { email, password },
      depth: 0,
      req,
    })
    if (!token) return "failed"
    const users = req.payload.collections[config.usersSlug]?.config
    if (!users) return "failed"
    return {
      cookie: generatePayloadCookie({
        collectionAuthConfig: users.auth,
        cookiePrefix: req.payload.config.cookiePrefix,
        token,
      }),
    }
  })
}

/** Adds the invite's role to the account the visitor is signed in to. */
async function acceptIntoAccount(
  req: PayloadRequest,
  config: ResolvedInvitesConfig,
  invite: InviteDoc,
): Promise<true | AcceptError> {
  const user: InviteUser | null = await config.currentUser(req)
  if (!user) return "not-signed-in"
  if (invite.email && !sameEmail(invite.email, user.email)) return "email-mismatch"

  return oneAtATime(req, invite.id, async () => {
    const closed = await stillOpen(req, config, invite)
    if (closed) return closed
    await req.payload.update({
      collection: config.usersSlug,
      id: user.id,
      data: {
        [config.rolesField]: rolesAfterAccepting(rolesOf(user, config.rolesField), invite.role),
      } as never,
      overrideAccess: true,
      depth: 0,
      req,
    })
    await markAccepted(req, invite, user.id)
    return true as const
  })
}

/**
 * `POST /api/invites/accept`, the invite page's form (a plain HTML form, so it answers with
 * redirects): `intent=create` makes the account and signs them in; `intent=accept` adds the
 * role to the account they're signed in to. Either way they land in the admin, or back on the
 * invite page with an `error`.
 */
export const acceptEndpoint = (config: ResolvedInvitesConfig): Endpoint => ({
  path: ACCEPT_PATH,
  method: "post",
  handler: async (req) => {
    if (!(await config.enabled(req))) {
      return Response.json({ message: "Not Found" }, { status: 404, headers: noStore })
    }
    if (isCrossSite(req, config)) {
      return Response.json({ message: "Forbidden" }, { status: 403, headers: noStore })
    }
    const form = req.formData ? await req.formData().catch(() => null) : null
    const adminRoute = req.payload.config.routes.admin
    const token = form ? field(form, "token") : ""
    if (!form || !isTokenShaped(token)) return seeOther(adminRoute)

    const invite = await findInvite(req, token)
    const back = (error: AcceptError) =>
      seeOther(`${joinPath(adminRoute, invite?.role ?? "invite", token)}?error=${error}`)
    if (!invite) return back("invalid")
    const state = inviteState(invite)
    if (state !== "open") return back(state)

    try {
      if (field(form, "intent") === "accept") {
        const result = await acceptIntoAccount(req, config, invite)
        return result === true ? seeOther(adminRoute) : back(result)
      }
      const result = await createAccount(req, config, invite, form)
      return typeof result === "string"
        ? back(result)
        : seeOther(adminRoute, { "Set-Cookie": result.cookie })
    } catch (err) {
      req.payload.logger.error({ err }, "[invites] couldn't accept an invite")
      return back("failed")
    }
  },
})
