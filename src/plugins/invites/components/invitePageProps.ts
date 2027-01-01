import { redirect } from "next/navigation"
import type { CollectionSlug, PayloadRequest } from "payload"

import { invitesConfigOf } from "../config"
import {
  ERROR_MESSAGES,
  INVITES_SLUG,
  inviteState,
  isAcceptError,
  isTokenShaped,
  joinPath,
} from "../state"
import type { InviteDoc } from "../types"
import type { InvitePageProps } from "./InvitePage"

const UNAVAILABLE = "This invite link isn't valid. Ask whoever sent it for a new one."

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

/** What the invite page shows for `<admin>/join/<role>/<token>`. */
export async function invitePageProps(
  req: PayloadRequest,
  segments: string[],
  error: unknown,
): Promise<InvitePageProps> {
  const { routes } = req.payload.config
  const config = invitesConfigOf(req.payload.config)
  const [, roleSegment, token] = segments
  const base = {
    siteName: config ? await config.siteName({ payload: req.payload, req }) : "",
    action: `${routes.api}/${INVITES_SLUG}/accept`,
    loginHref: `${routes.admin === "/" ? "" : routes.admin}/login`,
  }
  const closed = (message: string): InvitePageProps => ({ ...base, kind: "closed", message })

  if (!config || !(await config.enabled(req))) return closed(UNAVAILABLE)
  if (!isTokenShaped(token) || segments.length !== 3) return closed(UNAVAILABLE)
  const invite = await findInvite(req, token)
  const role = invite && config.roles.find((r) => r.value === invite.role)
  if (!invite || !role) return closed(UNAVAILABLE)

  const path = joinPath(routes.admin, invite.role, token)
  // A link whose role was edited out of date still opens the invite's own page.
  if (roleSegment !== invite.role) redirect(path)

  const state = inviteState(invite)
  if (state !== "open") return closed(ERROR_MESSAGES[state])

  const user = await config.currentUser(req)
  return {
    ...base,
    loginHref: `${base.loginHref}?redirect=${encodeURIComponent(path)}`,
    kind: "open",
    token,
    role,
    email: invite.email ?? null,
    signedInAs: user ? { name: user.name ?? null, email: user.email ?? null } : null,
    error: isAcceptError(error) ? ERROR_MESSAGES[error] : null,
  }
}
