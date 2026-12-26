import type { Endpoint, PayloadHandler, PayloadRequest } from "payload"

import { isStaff } from "@/access/roles"
import { integrationStatus, listmonkServer } from "@/integrations"
import {
  getNewsletterStatus,
  type NewsletterStatus,
  subscribeMember,
  subscribeVerifiedMember,
  unsubscribeMember,
} from "@/integrations/listmonk"
import type { User } from "@/payload-types"
import { ssoOptions } from "@/plugins/signIn"
import { getSignedInUser } from "@/plugins/sso"
import { isPlaceholderEmail } from "@/plugins/sso/placeholderEmail"
import { getSiteURL } from "@/utilities/getURL"

const PATH = "/newsletter/subscription"

/** What the account page shows about the signed-in reader's newsletter. */
export interface NewsletterSubscription {
  /** Null for a member with no address yet (they signed up with Destiny.gg). */
  email: string | null
  status: NewsletterStatus
}

const message = (text: string, status: number) => Response.json({ message: text }, { status })

/**
 * Whoever is signed in, with the address they'd subscribe. Only ever their own: nothing in the
 * request can name another.
 */
async function reader(req: PayloadRequest): Promise<{ user: User; email: string | null } | null> {
  const user = (await getSignedInUser(req, ssoOptions)) as unknown as User | null
  if (!user) return null
  return { user, email: isPlaceholderEmail(user.email) ? null : user.email }
}

/** Runs `act` for the signed-in reader, and answers with where their subscription stands. */
const handler =
  (
    act: (user: User, email: string) => Promise<NewsletterStatus>,
    { write }: { write: boolean },
  ): PayloadHandler =>
  async (req) => {
    if (!integrationStatus(listmonkServer).configured) return message("Not Found", 404)
    // A browser always names the page's origin on a write.
    if (write && req.headers.get("origin") !== new URL(getSiteURL()).origin) {
      return message("Forbidden", 403)
    }
    const signedIn = await reader(req)
    if (!signedIn) return message("Sign in first.", 401)
    const { user, email } = signedIn
    if (!email) {
      if (write) return message("Your account has no email address yet.", 400)
      return Response.json({ email, status: "none" } satisfies NewsletterSubscription)
    }
    try {
      const status = await act(user, email)
      return Response.json({ email, status } satisfies NewsletterSubscription)
    } catch (err) {
      req.payload.logger.error({ err }, "[newsletter] couldn't reach the mailing list")
      return message("We couldn't reach the mailing list. Please try again shortly.", 502)
    }
  }

/**
 * Subscribes a member straight away: their sign-in provider verified the address. Staff can type
 * any address into their admin account, so theirs gets the usual confirmation email.
 */
async function subscribe(user: User, email: string): Promise<NewsletterStatus> {
  if (user.emailVerified === true && !isStaff(user)) {
    return subscribeVerifiedMember({ email, name: user.name ?? undefined })
  }
  const current = await getNewsletterStatus(email)
  if (current === "subscribed" || current === "blocked") return current
  await subscribeMember({ email, name: user.name ?? undefined })
  return "pending"
}

async function unsubscribe(_user: User, email: string): Promise<NewsletterStatus> {
  await unsubscribeMember(email)
  return "none"
}

/**
 * The signed-in reader's own newsletter subscription, for the account page: read it, start it
 * and stop it. Payload endpoints, since members aren't `req.user` and the Worker that renders
 * the page has no Listmonk credentials.
 */
export const newsletterSubscriptionEndpoints: Endpoint[] = [
  {
    path: PATH,
    method: "get",
    handler: handler((_user, email) => getNewsletterStatus(email), { write: false }),
  },
  { path: PATH, method: "post", handler: handler(subscribe, { write: true }) },
  { path: PATH, method: "delete", handler: handler(unsubscribe, { write: true }) },
]
