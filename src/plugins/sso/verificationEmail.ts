import type { Payload } from "payload"

import { isPlaceholderEmail } from "./placeholderEmail"

export interface EmailContent {
  subject: string
  html: string
  text: string
}

/**
 * The default verification email, plain: a link and two sentences. A site passes its own
 * (`verificationEmail` in the plugin's options) to match its other mail.
 */
export async function plainVerificationEmail(url: string): Promise<EmailContent> {
  const intro = "To confirm this is your email address, open this link within the hour:"
  const outro = "If you didn't ask for this, you can ignore this email."
  const href = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")
  return {
    subject: "Confirm your email address",
    html: [`<p>${intro}</p>`, `<p><a href="${href}">${href}</a></p>`, `<p>${outro}</p>`].join("\n"),
    text: [intro, url, outro].join("\n\n"),
  }
}

/**
 * Better Auth's `sendVerificationEmail`, through Payload's email adapter, so it goes wherever
 * Payload's own mail does (Cloudflare Email Sending, or the log where that isn't configured).
 * Never sends to a placeholder address, which can't receive mail.
 */
export async function sendVerificationEmail(
  payload: Payload,
  { email, url }: { email: string; url: string },
  write: (
    url: string,
    args: { payload: Payload },
  ) => Promise<EmailContent> = plainVerificationEmail,
): Promise<void> {
  if (isPlaceholderEmail(email)) return
  await payload.sendEmail({ to: email, ...(await write(url, { payload })) })
}
