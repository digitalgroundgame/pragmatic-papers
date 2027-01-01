import type { EmailAdapter, Payload, SendEmailOptions } from "payload"

import type { CloudflareEmailIntegration, EmailAddress } from "./email"

type NodemailerAddress = string | { address: string; name?: string }

/** `"Name" <a@b.c>` or `Name <a@b.c>` as `{ name, address }`; a bare address as itself. */
function parseAddress(value: string): EmailAddress | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  const named = /^(?:"((?:[^"\\]|\\.)*)"|([^<]*?))\s*<([^>]+)>$/.exec(trimmed)
  if (!named) return trimmed
  const name = (named[1] ?? named[2] ?? "").replace(/\\(.)/g, "$1").trim()
  const address = named[3]!.trim()
  return name ? { address, name } : address
}

/** A comma-separated list, splitting only outside quotes and angle brackets. */
function splitList(value: string): string[] {
  const parts: string[] = []
  let current = ""
  let quoted = false
  let angled = false
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]!
    if (ch === "\\" && quoted) {
      current += ch + (value[i + 1] ?? "")
      i++
      continue
    }
    if (ch === '"') quoted = !quoted
    else if (!quoted && ch === "<") angled = true
    else if (!quoted && ch === ">") angled = false
    if (ch === "," && !quoted && !angled) {
      parts.push(current)
      current = ""
    } else {
      current += ch
    }
  }
  parts.push(current)
  return parts
}

/** Nodemailer's address shapes (Payload's `sendEmail` takes its options) as a flat list. */
export function toAddresses(value: unknown): EmailAddress[] {
  if (value === undefined || value === null) return []
  const list = (Array.isArray(value) ? value : [value]) as NodemailerAddress[]
  return list.flatMap((item): EmailAddress[] => {
    if (typeof item === "string") {
      return splitList(item)
        .map(parseAddress)
        .filter((a): a is EmailAddress => a !== null)
    }
    if (item && typeof item === "object" && typeof item.address === "string") {
      return [item.name ? { address: item.address, name: item.name } : item.address]
    }
    return []
  })
}

const addressOf = (value: EmailAddress): string =>
  typeof value === "string" ? value : value.address

/**
 * Whether an address can receive mail. `.invalid` is reserved and never can (RFC 2606); the
 * site gives one to members whose sign-in shared no address (`src/plugins/sso`).
 */
export const canReceive = (value: EmailAddress): boolean =>
  !/\.invalid>?$/i.test(addressOf(value).trim())

const body = (value: SendEmailOptions["html"]): string | undefined =>
  typeof value === "string"
    ? value
    : typeof Buffer !== "undefined" && Buffer.isBuffer(value)
      ? value.toString("utf8")
      : undefined

/**
 * Payload's email adapter over a Cloudflare Email Sending connection: password resets and
 * anything else that calls `payload.sendEmail`. Payload logs mail to the console instead
 * when the config has no adapter, which is what an unconfigured deployment keeps.
 *
 * `siteName` names the sender when the connection doesn't. It's read as each email goes out:
 * Payload's own `defaultFromName` is fixed when the server starts.
 */
export function cloudflareEmailAdapter(
  connection: CloudflareEmailIntegration,
  siteName: (args: { payload: Payload }) => Promise<string>,
): EmailAdapter {
  return ({ payload }) => {
    const sender = connection.sender()
    return {
      name: "cloudflare-email",
      defaultFromAddress: sender?.address ?? "",
      defaultFromName: sender?.name ?? "",
      async sendEmail(message) {
        const to = toAddresses(message.to).filter(canReceive)
        if (!to.length) {
          // Every recipient was a placeholder address, which nothing is sent to.
          payload.logger.info(`Not sending "${message.subject}": no recipient can receive it`)
          return null
        }
        const from = toAddresses(message.from)[0] ?? sender ?? undefined
        const named = typeof from === "object" && from.name
        const [replyTo] = toAddresses(message.replyTo)
        const messageId = await connection.send({
          to,
          cc: toAddresses(message.cc).filter(canReceive),
          bcc: toAddresses(message.bcc).filter(canReceive),
          from:
            sender && !named && from && addressOf(from) === sender.address
              ? { address: sender.address, name: await siteName({ payload }) }
              : from,
          replyTo,
          subject: typeof message.subject === "string" ? message.subject : "",
          html: body(message.html),
          text: body(message.text),
        })
        payload.logger.info({ messageId }, `Sent "${message.subject}" with Cloudflare Email`)
        return messageId
      },
    }
  }
}
