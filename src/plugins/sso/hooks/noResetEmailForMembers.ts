import type { CollectionBeforeOperationHook } from "payload"

import type { ResolvedSsoConfig } from "../types"

/**
 * Sends no password-reset email to anyone `isPayloadUser` refuses. Members share the users
 * table, so Payload's forgot-password would mail them a link that `onlyPayloadUsers` then
 * refuses. The answer is the same as for an unknown address, so it says nothing about who
 * has an account.
 */
export function noResetEmailForMembers(config: ResolvedSsoConfig): CollectionBeforeOperationHook {
  return async ({ args, operation, req }) => {
    if (operation !== "forgotPassword") return args
    const email = (args as { data?: { email?: unknown } }).data?.email
    if (typeof email !== "string" || !email.trim()) return args

    const { docs } = await req.payload.find({
      collection: config.usersSlug as "users",
      where: { email: { equals: email.toLowerCase().trim() } },
      limit: 1,
      depth: 0,
      overrideAccess: true,
      pagination: false,
      req,
    })
    const user = docs[0] as Record<string, unknown> | undefined
    if (user && !config.isPayloadUser(user)) return { ...args, disableEmail: true }
    return args
  }
}
