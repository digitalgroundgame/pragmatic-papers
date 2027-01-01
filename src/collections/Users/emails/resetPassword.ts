import type { PayloadRequest } from "payload"

import { renderAccountEmail } from "@/emails/AccountEmail"
import { getSiteURL } from "@/utilities/getURL"
import { siteNameOf } from "@/globals/SiteSettings/siteNameOf"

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

const siteNameFor = async (req?: Pick<PayloadRequest, "payload">): Promise<string> => {
  if (!req) throw new Error("A password-reset email needs the request")
  return siteNameOf({ payload: req.payload })
}

export const resetPasswordSubject = async (args?: {
  req?: Pick<PayloadRequest, "payload">
}): Promise<string> => `Reset your password for ${await siteNameFor(args?.req)}`

export async function resetPasswordHTML(args?: {
  req?: Pick<PayloadRequest, "payload">
  token?: string
}): Promise<string> {
  const { req, token } = args ?? {}
  if (!req || !token) throw new Error("A password-reset email needs the request and its token")
  const { html } = await renderAccountEmail({
    preview: "Choose a new password. The link works for an hour.",
    heading: "Reset your password",
    intro: `Someone asked to reset the password for your account on ${await siteNameFor(req)}. To choose a new one, use this button within the hour.`,
    action: { label: "Choose a new password", url: resetPasswordURL(req, token) },
    outro: "If that wasn't you, you can ignore this email. Your password stays the same.",
    siteUrl: getSiteURL(),
  })
  return html
}
