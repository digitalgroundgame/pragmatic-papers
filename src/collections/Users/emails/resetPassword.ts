import type { PayloadRequest } from "payload"

import { getSiteURL } from "@/utilities/getURL"

/**
 * The link in a password-reset email. Built from `SERVER_URL` rather than the request's host,
 * which Payload would otherwise use: a reset asked for through another hostname (the
 * production Worker's gateway forwards `/api` to the origin) would link somewhere the admin
 * doesn't work, or nowhere.
 */
export function resetPasswordURL(req: Pick<PayloadRequest, "payload">, token: string): string {
  const { routes, admin } = req.payload.config
  return `${getSiteURL()}${routes.admin}${admin.routes.reset}/${encodeURIComponent(token)}`
}

export const resetPasswordSubject = (): string => "Reset your Pragmatic Papers password"

/** Plain on purpose: a link and two sentences. */
export function resetPasswordHTML(args?: {
  req?: Pick<PayloadRequest, "payload">
  token?: string
}): string {
  const { req, token } = args ?? {}
  if (!req || !token) throw new Error("A password-reset email needs the request and its token")
  const url = resetPasswordURL(req, token)
  return [
    "<p>Someone asked to reset the password for your Pragmatic Papers account. To choose a new one, open this link within the hour:</p>",
    `<p><a href="${url}">${url}</a></p>`,
    "<p>If that wasn't you, you can ignore this email. Your password stays the same.</p>",
  ].join("\n")
}
