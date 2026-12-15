import type { Payload } from "payload"

import { isPlaceholderEmail } from "./placeholderEmail"

/** Plain on purpose: a link and two sentences. Human-written copy can replace it. */
export function verificationEmail(url: string): { subject: string; html: string; text: string } {
  const intro =
    "To confirm this is your email address for your Pragmatic Papers account, open this link within the hour:"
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
): Promise<void> {
  if (isPlaceholderEmail(email)) return
  await payload.sendEmail({ to: email, ...verificationEmail(url) })
}
