import { randomBytes } from "node:crypto"
import type { Payload } from "payload"

/**
 * The account the repo's help docs are credited to, whoever wrote them: they're written with AI
 * help (Claude or another tool) as often as by hand, so the byline names the site, not a tool.
 * `.invalid` is a domain that can never take
 * mail, so nobody can reset its password, and the password it's created with is thrown away: no
 * one signs in as it. It's a member, so it isn't listed on /contributors.
 */
export const DOCS_ACCOUNT = {
  email: "docs@pragmaticpapers.invalid",
  name: "Pragmatic Papers Docs",
  slug: "pragmatic-papers-docs",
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
