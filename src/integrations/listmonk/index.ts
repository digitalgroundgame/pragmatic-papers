import { REQUIRED_ENV } from "./connection"

/**
 * Listmonk REST client.
 *
 * Listmonk is the self-hosted mailing list manager that owns subscribers,
 * unsubscribes, suppression, and the daily campaign queue for the newsletter.
 * This module is the only place the rest of the codebase talks to Listmonk.
 *
 * Required env vars:
 *   LISTMONK_BASE_URL                   e.g. https://listmonk.example.com
 *   LISTMONK_API_USER                   admin/API user
 *   LISTMONK_API_TOKEN                  admin/API token
 *   LISTMONK_NEWSLETTER_LIST_ID         numeric ID of the "Newsletter" list
 *                                       (used by the admin /api/campaigns calls)
 *   LISTMONK_NEWSLETTER_LIST_UUID       UUID of the same list (used by the
 *                                       public /api/public/subscription endpoint,
 *                                       which only accepts list_uuids not list_ids)
 *   NEWSLETTER_FROM_EMAIL               e.g. "Pragmatic Papers <newsletter@newsletter.example.com>"
 */

interface ListmonkConfig {
  baseUrl: string
  apiUser: string
  apiToken: string
  newsletterListId: number
  newsletterListUuid: string
  fromEmail: string
}

/** A non-2xx answer from Listmonk's admin API, with its status. */
export class ListmonkError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = "ListmonkError"
  }
}

function readConfig(): ListmonkConfig {
  for (const key of REQUIRED_ENV) {
    if (!process.env[key]) throw new Error(`Missing required env var: ${key}`)
  }
  // Must be a real integer — a non-numeric value (e.g. the list name or UUID set
  // by mistake) parses to NaN, which serializes to `lists: [null]` and silently
  // creates campaigns with no list attached.
  const newsletterListId = Number(process.env.LISTMONK_NEWSLETTER_LIST_ID)
  if (!Number.isInteger(newsletterListId) || newsletterListId <= 0) {
    throw new Error(
      `LISTMONK_NEWSLETTER_LIST_ID must be a positive integer, got: "${process.env.LISTMONK_NEWSLETTER_LIST_ID}"`,
    )
  }
  return {
    baseUrl: process.env.LISTMONK_BASE_URL!.replace(/\/$/, ""),
    apiUser: process.env.LISTMONK_API_USER!,
    apiToken: process.env.LISTMONK_API_TOKEN!,
    newsletterListId,
    newsletterListUuid: process.env.LISTMONK_NEWSLETTER_LIST_UUID!,
    fromEmail: process.env.NEWSLETTER_FROM_EMAIL!,
  }
}

async function listmonkFetch<T>(
  path: string,
  init: RequestInit & { searchParams?: Record<string, string | string[]> } = {},
): Promise<T> {
  const cfg = readConfig()
  const url = new URL(`${cfg.baseUrl}/api${path}`)
  if (init.searchParams) {
    for (const [k, v] of Object.entries(init.searchParams)) {
      // Listmonk expects repeated params (?status=scheduled&status=running) for
      // multi-value filters.
      if (Array.isArray(v)) {
        for (const item of v) url.searchParams.append(k, item)
      } else {
        url.searchParams.set(k, v)
      }
    }
  }
  const auth = `token ${cfg.apiUser}:${cfg.apiToken}`
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: auth,
      ...(init.headers || {}),
    },
    cache: "no-store",
  })
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new ListmonkError(
      `Listmonk ${init.method ?? "GET"} ${path} → ${res.status}: ${body}`,
      res.status,
    )
  }
  const json = (await res.json()) as { data: T }
  return json.data
}

export interface CreateCampaignInput {
  name: string
  subject: string
  bodyHtml: string
  /** ISO 8601; Listmonk schedules at this wall-clock instant. */
  sendAt: string
  /**
   * Admin-only string tags attached to the campaign. Used by the newsletter
   * job for idempotency identifiers (e.g. "vol-12", "art-5") — these show
   * as chips in Listmonk's admin UI but never go to recipients.
   */
  tags?: string[]
}

interface ListmonkCampaign {
  id: number
  name: string
  status: string
  send_at: string | null
  started_at?: string | null
  tags: string[] | null
  lists: { id: number; name: string }[] | null
}

export interface ScheduledCampaignSummary {
  id: number
  name: string
  status: string
  sendAt: Date
  tags: string[]
}

/**
 * Listmonk silently drops lists the API user's role lacks Get/Manage permission
 * for (FilterListsByPerm), persisting a campaign with no recipients and no
 * error. Verify the newsletter list survived the round-trip so it surfaces
 * instead of going out empty.
 */
function assertListAttached(campaign: ListmonkCampaign, cfg: ListmonkConfig, verb: string): void {
  if (!campaign.lists?.some((l) => l.id === cfg.newsletterListId)) {
    throw new Error(
      `Listmonk ${verb} campaign #${campaign.id} without list ${cfg.newsletterListId} attached. ` +
        `The API user "${cfg.apiUser}" likely lacks Get/Manage permission on that list — ` +
        `check its role in Listmonk admin (Users → Roles).`,
    )
  }
}

/** Moves a draft campaign to `scheduled`, to go out at its `send_at`. */
export async function scheduleCampaign(campaignId: number): Promise<void> {
  await listmonkFetch<ListmonkCampaign>(`/campaigns/${campaignId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: "scheduled" }),
  })
}

/**
 * Create a campaign in `scheduled` status, targeting the configured newsletter
 * list, with the given pre-rendered HTML body. Returns the new campaign id.
 *
 * Listmonk requires two calls — POST creates as `draft`, then PUT status
 * transitions to `scheduled`. We do both here so callers don't have to.
 */
export async function createScheduledCampaign(input: CreateCampaignInput): Promise<number> {
  const cfg = readConfig()
  const created = await listmonkFetch<ListmonkCampaign>("/campaigns", {
    method: "POST",
    body: JSON.stringify({
      name: input.name,
      subject: input.subject,
      lists: [cfg.newsletterListId],
      from_email: cfg.fromEmail,
      content_type: "html",
      body: input.bodyHtml,
      send_at: input.sendAt,
      type: "regular",
      messenger: "email",
      tags: input.tags ?? [],
    }),
  })
  assertListAttached(created, cfg, "created")
  await scheduleCampaign(created.id)
  return created.id
}

export interface UpdateCampaignContentInput {
  campaignId: number
  name: string
  subject: string
  bodyHtml: string
  /** Re-sent unchanged so updating content never reshuffles existing send times. */
  sendAt: string
  tags: string[]
}

/**
 * Overwrite an existing campaign's editable content (name, subject, body) while
 * preserving its schedule. Listmonk only permits edits to draft/paused/scheduled
 * campaigns, so callers must not pass one that's already running or sent.
 */
export async function updateScheduledCampaign(input: UpdateCampaignContentInput): Promise<void> {
  const cfg = readConfig()
  const updated = await listmonkFetch<ListmonkCampaign>(`/campaigns/${input.campaignId}`, {
    method: "PUT",
    body: JSON.stringify({
      name: input.name,
      subject: input.subject,
      lists: [cfg.newsletterListId],
      from_email: cfg.fromEmail,
      content_type: "html",
      body: input.bodyHtml,
      send_at: input.sendAt,
      type: "regular",
      messenger: "email",
      tags: input.tags,
    }),
  })
  assertListAttached(updated, cfg, "updated")
}

/**
 * Returns all `scheduled` or `running` campaigns on the newsletter list with a
 * non-null send_at. The latest send_at is the baseline for the queue-overlap policy.
 */
export async function listScheduledCampaigns(): Promise<ScheduledCampaignSummary[]> {
  const cfg = readConfig()
  const data = await listmonkFetch<{ results: ListmonkCampaign[] }>("/campaigns", {
    searchParams: {
      status: ["scheduled", "running"],
      list_id: String(cfg.newsletterListId),
      per_page: "200",
    },
  })
  return data.results
    .filter((c) => c.send_at !== null)
    .map((c) => ({
      id: c.id,
      name: c.name,
      status: c.status,
      sendAt: new Date(c.send_at!),
      tags: c.tags ?? [],
    }))
}

/** A campaign of any status, for matching an article to what was already made for it. */
export interface TaggedCampaign {
  id: number
  status: string
  sendAt: Date | null
  /** Whether it ever began sending: a cancelled campaign may have reached some subscribers. */
  started: boolean
  tags: string[]
}

/** Every campaign carrying all of `tags`, whatever its status, sent ones included. */
export async function listCampaignsByTags(tags: string[]): Promise<TaggedCampaign[]> {
  const campaigns: ListmonkCampaign[] = []
  for (let page = 1; ; page++) {
    const { results, total } = await listmonkFetch<{ results: ListmonkCampaign[]; total: number }>(
      "/campaigns",
      { searchParams: { tag: tags, no_body: "true", per_page: "200", page: String(page) } },
    )
    campaigns.push(...results)
    if (results.length === 0 || campaigns.length >= total) break
  }
  return campaigns
    .map((c) => ({
      id: c.id,
      status: c.status,
      sendAt: c.send_at ? new Date(c.send_at) : null,
      started: Boolean(c.started_at),
      tags: c.tags ?? [],
    }))
    .filter((c) => tags.every((tag) => c.tags.includes(tag)))
}

export interface SubscribeMemberInput {
  email: string
  /** Optional display name; Listmonk stores it but it's not required. */
  name?: string
}

/**
 * Subscribe an email to the newsletter list. Listmonk applies the list's
 * double-opt-in configuration: status becomes `enabled` (confirmed) only after
 * the recipient clicks the confirmation link.
 */
export async function subscribeMember(input: SubscribeMemberInput): Promise<void> {
  const cfg = readConfig()
  // The /public endpoint mirrors what Listmonk's hosted form does; it triggers
  // double-opt-in if the list is configured for it. It only accepts list_uuids
  // (not list_ids) — that's why we keep the UUID alongside the numeric id.
  const res = await fetch(`${cfg.baseUrl}/api/public/subscription`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: input.email,
      name: input.name ?? input.email.split("@")[0],
      list_uuids: [cfg.newsletterListUuid],
    }),
    cache: "no-store",
  })
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`Listmonk public subscription → ${res.status}: ${body}`)
  }
}

/** The account page waits for Listmonk no longer than this. */
const SUBSCRIPTION_TIMEOUT_MS = 5000

/**
 * Whether an address gets the newsletter. `pending` hasn't clicked the opt-in link yet;
 * `blocked` is blocklisted (it bounced, complained, or opted out of all email), so Listmonk won't
 * email it at all.
 */
export type NewsletterStatus = "subscribed" | "pending" | "none" | "blocked"

/**
 * The part of an address to search Listmonk for. Some versions read the search as a regular
 * expression and others as plain text, so this is its longest run that means the same in both.
 */
const searchTerm = (email: string): string =>
  email
    .split(/[^\w.@-]+/)
    .reduce((longest, part) => (part.length > longest.length ? part : longest), "")

/** The subscriber with exactly this address. Needs `subscribers:get_all`. */
async function findSubscriber(email: string): Promise<ListmonkSubscriber | null> {
  const wanted = email.toLowerCase()
  const { results, total } = await listmonkFetch<{
    results: ListmonkSubscriber[] | null
    total: number
  }>("/subscribers", {
    searchParams: { search: searchTerm(wanted), per_page: "100" },
    signal: AbortSignal.timeout(SUBSCRIPTION_TIMEOUT_MS),
  })
  const found = (results ?? []).find((subscriber) => subscriber.email.toLowerCase() === wanted)
  // Listmonk before v5 ignores `search`, so a miss in one page of many says nothing.
  if (!found && total > (results?.length ?? 0)) {
    throw new Error(`Listmonk's subscriber search matched ${total}, too many to look through`)
  }
  return found ?? null
}

function newsletterStatus(subscriber: ListmonkSubscriber | null): NewsletterStatus {
  if (!subscriber) return "none"
  if (subscriber.status === "blocklisted") return "blocked"
  const { newsletterListId } = readConfig()
  const list = subscriber.lists?.find(({ id }) => id === newsletterListId)
  if (list?.subscription_status === "confirmed") return "subscribed"
  if (list?.subscription_status === "unconfirmed") return "pending"
  return "none"
}

export const getNewsletterStatus = async (email: string): Promise<NewsletterStatus> =>
  newsletterStatus(await findSubscriber(email))

async function changeSubscription(
  subscriberId: number,
  change: { action: "add"; status: "confirmed" } | { action: "unsubscribe" },
): Promise<void> {
  await listmonkFetch<boolean>("/subscribers/lists", {
    method: "PUT",
    body: JSON.stringify({
      ids: [subscriberId],
      target_list_ids: [readConfig().newsletterListId],
      ...change,
    }),
    signal: AbortSignal.timeout(SUBSCRIPTION_TIMEOUT_MS),
  })
}

/**
 * Subscribes an address without the opt-in email, so only for one its owner has proved is
 * theirs. Needs `subscribers:manage`, and Manage on the newsletter list.
 */
export async function subscribeVerifiedMember(
  input: SubscribeMemberInput,
): Promise<NewsletterStatus> {
  const subscriber = await findSubscriber(input.email)
  if (subscriber) {
    if (subscriber.status === "blocklisted") return "blocked"
    await changeSubscription(subscriber.id, { action: "add", status: "confirmed" })
    return "subscribed"
  }
  await listmonkFetch<ListmonkSubscriber>("/subscribers", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      name: input.name || input.email.split("@")[0],
      status: "enabled",
      lists: [readConfig().newsletterListId],
      preconfirm_subscriptions: true,
    }),
    signal: AbortSignal.timeout(SUBSCRIPTION_TIMEOUT_MS),
  })
  return "subscribed"
}

/** Takes an address off the newsletter. The same permissions as `subscribeVerifiedMember`. */
export async function unsubscribeMember(email: string): Promise<void> {
  const subscriber = await findSubscriber(email)
  if (subscriber) await changeSubscription(subscriber.id, { action: "unsubscribe" })
}

/** Where the newsletter list stands, from Listmonk's own counts. */
export interface NewsletterListStats {
  name: string
  /** Everyone on the list, whatever their subscription status. */
  total: number
  /** Clicked the double-opt-in link: these get the newsletter. */
  confirmed: number
  /** Signed up but haven't confirmed yet. */
  unconfirmed: number
  unsubscribed: number
}

export interface NewsletterSignup {
  id: number
  email: string
  /** When the subscriber was created in Listmonk. */
  createdAt: string
  /** Their subscription to the newsletter list: confirmed, unconfirmed or unsubscribed. */
  subscriptionStatus: string
  /** `blocklisted` when Listmonk won't email them at all, whatever the list says. */
  status: string
}

export interface NewsletterCampaign {
  id: number
  name: string
  subject: string
  status: string
  /** When it went (or goes) out: started_at once sending began, else send_at. */
  sendAt: string | null
  sent: number
  toSend: number
  views: number
  clicks: number
  bounces: number
}

interface ListmonkList {
  name: string
  subscriber_count: number
  /** Count per subscription status. Missing on Listmonk versions before it was added. */
  subscriber_statuses?: Record<string, number> | null
}

interface ListmonkSubscriber {
  id: number
  email: string
  status: string
  created_at: string
  lists: { id: number; subscription_status: string }[] | null
}

interface ListmonkCampaignWithStats extends ListmonkCampaign {
  subject: string
  started_at: string | null
  sent: number
  to_send: number
  views: number
  clicks: number
  bounces: number
}

/** The newsletter list's subscriber counts. Needs `lists:get_all` (or that list's Get). */
export async function getNewsletterListStats(init: RequestInit = {}): Promise<NewsletterListStats> {
  const cfg = readConfig()
  const list = await listmonkFetch<ListmonkList>(`/lists/${cfg.newsletterListId}`, init)
  const statuses = list.subscriber_statuses ?? {}
  return {
    name: list.name,
    total: list.subscriber_count,
    confirmed: statuses.confirmed ?? 0,
    unconfirmed: statuses.unconfirmed ?? 0,
    unsubscribed: statuses.unsubscribed ?? 0,
  }
}

/**
 * The newest subscribers on the newsletter list, newest first. Needs `subscribers:get_all`, or
 * `subscribers:get` with Get on the list.
 */
export async function listRecentSignups(
  limit: number,
  init: RequestInit = {},
): Promise<NewsletterSignup[]> {
  const cfg = readConfig()
  const data = await listmonkFetch<{ results: ListmonkSubscriber[] | null }>("/subscribers", {
    ...init,
    searchParams: {
      list_id: String(cfg.newsletterListId),
      order_by: "created_at",
      order: "desc",
      per_page: String(limit),
    },
  })
  return (data.results ?? []).map((s) => ({
    id: s.id,
    email: s.email,
    createdAt: s.created_at,
    subscriptionStatus:
      s.lists?.find((l) => l.id === cfg.newsletterListId)?.subscription_status ?? "unknown",
    status: s.status,
  }))
}

/**
 * The newest campaigns sent to the newsletter list, with Listmonk's send and tracking counts.
 * `/api/campaigns` has no list filter, so this reads a page and keeps the newsletter's.
 */
export async function listRecentCampaigns(
  limit: number,
  init: RequestInit = {},
): Promise<NewsletterCampaign[]> {
  const cfg = readConfig()
  const data = await listmonkFetch<{ results: ListmonkCampaignWithStats[] | null }>("/campaigns", {
    ...init,
    searchParams: {
      order_by: "created_at",
      order: "desc",
      per_page: "50",
      no_body: "true",
    },
  })
  return (data.results ?? [])
    .filter((c) => c.lists?.some((l) => l.id === cfg.newsletterListId))
    .slice(0, limit)
    .map((c) => ({
      id: c.id,
      name: c.name,
      subject: c.subject,
      status: c.status,
      sendAt: c.started_at ?? c.send_at,
      sent: c.sent,
      toSend: c.to_send,
      views: c.views,
      clicks: c.clicks,
      bounces: c.bounces,
    }))
}

/** Listmonk's own admin, for everything System → Newsletter doesn't show. */
export function listmonkAdminUrl(): string {
  return `${readConfig().baseUrl}/admin`
}
