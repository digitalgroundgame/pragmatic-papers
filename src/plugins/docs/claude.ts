import { randomBytes } from "node:crypto"
import type { Payload } from "payload"

/**
 * The account Claude's help docs are credited to. `.invalid` is a domain that can never take
 * mail, so nobody can reset its password, and the password it's created with is thrown away: no
 * one signs in as it. It's a member, so it isn't listed on /contributors.
 */
export const CLAUDE_ACCOUNT = {
  email: "claude@pragmaticpapers.invalid",
  name: "Claude",
  slug: "claude",
} as const

/** The id of Claude's account on this site, or null when it hasn't been made yet. */
export async function findClaudeAccount(payload: Payload): Promise<number | string | null> {
  const { docs } = await payload.find({
    collection: "users",
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    select: { email: true },
    where: { email: { equals: CLAUDE_ACCOUNT.email } },
  })
  return docs[0]?.id ?? null
}

/** Claude's account, made the first time a site syncs the docs. */
export async function ensureClaudeAccount(payload: Payload): Promise<number | string> {
  const existing = await findClaudeAccount(payload)
  if (existing !== null) return existing
  const user = await payload.create({
    collection: "users",
    overrideAccess: true,
    // No Gravatar lookup: the address has no picture, and the lookup would call out.
    context: { disableRevalidate: true, skipGravatar: true },
    data: {
      ...CLAUDE_ACCOUNT,
      password: randomBytes(32).toString("base64url"),
      roles: ["member"],
    },
  })
  return user.id
}
