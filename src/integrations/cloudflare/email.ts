import { env, type Integration } from "../types"

/** An address, bare or with a display name. */
export type EmailAddress = string | { address: string; name?: string }

export interface EmailMessage {
  to: EmailAddress | EmailAddress[]
  cc?: EmailAddress | EmailAddress[]
  bcc?: EmailAddress | EmailAddress[]
  /** Defaults to the connection's sender. */
  from?: EmailAddress
  replyTo?: EmailAddress
  subject: string
  html?: string
  text?: string
}

export interface CloudflareEmailIntegration extends Integration {
  /** The sender every message goes out as unless it names its own, or null when unset. */
  sender(): { address: string; name: string } | null
  /**
   * Send one message through Cloudflare Email Sending's REST API. Resolves with the message
   * ID once Cloudflare has accepted it; throws when the connection is not configured or
   * Cloudflare refuses, with Cloudflare's own error messages and never the token.
   */
  send(message: EmailMessage, opts?: { fetchImpl?: typeof fetch }): Promise<string | null>
}

export interface CloudflareEmailOptions {
  id: string
  label: string
  /** Environment variable holding the Cloudflare account ID. */
  accountEnv: string
  /** Environment variable holding an account API token with **Email Sending: Edit**. */
  tokenEnv: string
  /** Environment variable holding the sender address, on a domain onboarded to Email Sending. */
  fromEnv: string
  /** Environment variable holding the sender's display name. */
  fromNameEnv: string
  defaultFromName: string
}

const API = "https://api.cloudflare.com/client/v4"

/**
 * How long a send may take. Payload's forgot-password sends inside its database transaction,
 * so a stalled request would hold a pooled connection and the user's row until it gave up.
 */
export const SEND_TIMEOUT_MS = 10_000

interface SendEnvelope {
  success?: boolean
  errors?: { code?: number; message?: string }[]
  result?: { message_id?: string } | null
}

/** Cloudflare's REST API takes `{ address, name }` objects, with `name` optional. */
function address(value: EmailAddress): string | { address: string; name: string } {
  if (typeof value === "string" || !value.name) {
    return typeof value === "string" ? value : value.address
  }
  return { address: value.address, name: value.name }
}

function addresses(value: EmailAddress | EmailAddress[] | undefined) {
  if (value === undefined) return undefined
  const list = Array.isArray(value) ? value : [value]
  return list.length ? list.map(address) : undefined
}

/**
 * Cloudflare Email Sending, for the site's own mail: Payload's password resets, form
 * notifications and Better Auth's verification links. It's a plain HTTPS call, so it works
 * the same in Node and in a Worker. The sending domain is onboarded in the dashboard
 * (Email Service → Email Sending), which writes its SPF and DKIM records.
 */
export function cloudflareEmail({
  id,
  label,
  accountEnv,
  tokenEnv,
  fromEnv,
  fromNameEnv,
  defaultFromName,
}: CloudflareEmailOptions): CloudflareEmailIntegration {
  const sender = () => {
    const from = env(fromEnv)
    return from ? { address: from, name: env(fromNameEnv) ?? defaultFromName } : null
  }
  const required = [accountEnv, tokenEnv, fromEnv]

  return {
    id,
    label,
    service: "Cloudflare",
    describe: () => {
      const from = sender()
      return from ? `cloudflare:email/${from.address}` : "cloudflare:email (no sender configured)"
    },
    required,
    optional: [fromNameEnv],
    sender,
    async send(message, { fetchImpl = fetch } = {}) {
      const account = env(accountEnv)
      const token = env(tokenEnv)
      const from = message.from ?? sender()
      if (!account || !token || !from) {
        throw new Error(`Cloudflare Email Sending needs ${required.join(", ")}`)
      }
      if (!message.html && !message.text) {
        throw new Error("An email needs an html or a text body")
      }

      const response = await fetchImpl(
        `${API}/accounts/${encodeURIComponent(account)}/email/sending/send`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          body: JSON.stringify({
            to: addresses(message.to),
            cc: addresses(message.cc),
            bcc: addresses(message.bcc),
            from: address(from),
            reply_to: message.replyTo ? address(message.replyTo) : undefined,
            subject: message.subject,
            html: message.html,
            text: message.text,
          }),
        },
      )

      let envelope: SendEnvelope = {}
      try {
        envelope = (await response.json()) as SendEnvelope
      } catch {
        // A proxy's HTML error page, say. The status below still says what happened.
      }

      if (!response.ok || envelope.success === false) {
        const reasons = (envelope.errors ?? [])
          .map((e) => [e.code, e.message].filter(Boolean).join(" "))
          .filter(Boolean)
        throw new Error(
          `Cloudflare Email Sending failed (HTTP ${response.status})${reasons.length ? `: ${reasons.join("; ")}` : ""}`,
        )
      }
      return envelope.result?.message_id ?? null
    },
  }
}
