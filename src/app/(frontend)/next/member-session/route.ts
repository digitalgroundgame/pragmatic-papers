import type { NextRequest } from "next/server"
import { NextResponse } from "next/server"
import type { PayloadRequest } from "payload"

import { isAdmin } from "@/access/roles"
import { getPayloadClient } from "@/data/payload"
import { ssoOptions } from "@/plugins/signIn"
import { startMemberSession } from "@/plugins/sso"

/**
 * Signs the browser in as a member, for local tools that view the site as one (the verify
 * skill's `shoot.ts --as member`): members sign in only through a provider, which a local
 * site has no credentials for. An admin names the member by address in `{ email }`; the
 * response carries the member's session cookies.
 */
export async function POST(req: NextRequest): Promise<Response> {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not available in production" }, { status: 403 })
  }

  const payload = await getPayloadClient()
  const { user } = await payload.auth({
    req: req as unknown as PayloadRequest,
    headers: req.headers,
  })
  if (!isAdmin(user)) {
    return NextResponse.json({ error: "Only admins can start a member's session" }, { status: 403 })
  }

  const body: unknown = await req.json().catch(() => null)
  const email =
    body && typeof body === "object" && "email" in body && typeof body.email === "string"
      ? body.email
      : null
  if (!email) {
    return NextResponse.json({ error: 'Send { "email": "<member address>" }' }, { status: 400 })
  }

  const result = await startMemberSession(payload, ssoOptions, email)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })

  const response = NextResponse.json({ email })
  for (const { name, value, httpOnly, maxAge } of result.cookies) {
    response.cookies.set(name, value, { path: "/", sameSite: "lax", httpOnly, maxAge })
  }
  return response
}
