import { randomBytes } from "node:crypto"
import type { Payload } from "payload"

/**
 * Claude's account, which the repo's help docs are credited to: Claude keeps them current as the
 * site changes. `.invalid` is a domain that can never take
 * mail, so nobody can reset its password, and the password it's created with is thrown away: no
 * one signs in as it. It's a member, so it isn't listed on /contributors.
 */
export const DOCS_ACCOUNT = {
  email: "claude@pragmaticpapers.invalid",
  name: "Claude",
  slug: "claude",
} as const

/** The id of the docs account on this site, or null when it hasn't been made yet. */
export async function findDocsAccount(payload: Payload): Promise<number | string | null> {
  const { docs } = await payload.find({
    collection: "users",
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    select: { email: true },
    where: { email: { equals: DOCS_ACCOUNT.email } },
  })
  return docs[0]?.id ?? null
}

/** The picture an admin gave the docs account, if any. */
export async function findDocsAvatar(payload: Payload): Promise<string | undefined> {
  const { docs } = await payload.find({
    collection: "users",
    depth: 0,
    limit: 1,
    // `avatarUrl` is hidden from the API, and members from most staff.
    overrideAccess: true,
    pagination: false,
    select: { avatarUrl: true },
    where: { email: { equals: DOCS_ACCOUNT.email } },
  })
  return (docs[0] as { avatarUrl?: string | null } | undefined)?.avatarUrl || undefined
}

/** The docs account, made the first time a site syncs the docs. */
export async function ensureDocsAccount(payload: Payload): Promise<number | string> {
  const existing = await findDocsAccount(payload)
  if (existing !== null) return existing
  const user = await payload.create({
    collection: "users",
    overrideAccess: true,
    // No Gravatar lookup: the address has no picture, and the lookup would call out.
    context: { disableRevalidate: true, skipGravatar: true },
    data: {
      ...DOCS_ACCOUNT,
      password: randomBytes(32).toString("base64url"),
      roles: ["member"],
    },
  })
  return user.id
}
