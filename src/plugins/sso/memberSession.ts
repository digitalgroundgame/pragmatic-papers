import type { CollectionSlug, Payload } from "payload"

import { getAuth } from "./auth"
import { resolveSsoConfig, type SignedInUser } from "./session"
import type { SsoPluginConfig } from "./types"

/** A cookie to set on the response that signs the browser in. */
export interface SessionCookie {
  name: string
  value: string
  httpOnly: boolean
  maxAge: number
}

export type MemberSessionResult =
  { ok: true; cookies: SessionCookie[] } | { ok: false; status: 404 | 409; error: string }

/**
 * Signs in a member without their provider, the session a provider sign-in would have made:
 * members have no password, so local tools that view the site as one (the verify skill's
 * `--as member`) start it here. Staff are refused, since they have a password login.
 */
export async function startMemberSession(
  payload: Payload,
  options: SsoPluginConfig,
  email: string,
): Promise<MemberSessionResult> {
  const config = resolveSsoConfig(options)
  if (!(await config.enabled({ payload }))) {
    return { ok: false, status: 409, error: "Single sign-on is off on System → Plugins" }
  }
  const { docs } = await payload.find({
    collection: config.usersSlug as CollectionSlug,
    where: { email: { equals: email.toLowerCase() } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const user = docs[0] as SignedInUser | undefined
  if (!user) return { ok: false, status: 404, error: `No user ${email}` }
  if (config.isPayloadUser(user)) {
    return { ok: false, status: 409, error: `${email} is staff: sign in with their password` }
  }

  const auth = await getAuth(payload, config)
  const context = await auth.$context
  const session = await context.internalAdapter.createSession(String(user.id))
  const { makeSignature } = await import("better-auth/crypto")
  const signed = `${session.token}.${await makeSignature(session.token, context.secret)}`
  return {
    ok: true,
    cookies: [
      { name: config.cookieName, value: signed, httpOnly: true, maxAge: config.sessionSeconds },
      { name: config.signedInCookie, value: "1", httpOnly: false, maxAge: config.sessionSeconds },
    ],
  }
}
