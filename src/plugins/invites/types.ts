import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import type { SitePluginOptions } from "@/utilities/registerPlugin"

/** A role an invite can give, and how its page describes it. */
export interface InviteRole {
  /** The value stored in the user's roles. */
  value: string
  /** Its name, e.g. "Writer". */
  label: string
  /** What someone with it does here, under the invite page's heading. */
  description: string
}

/** A user as the plugin reads it: a row of `usersSlug`. */
export type InviteUser = Record<string, unknown> & {
  id: number | string
  email?: string | null
  name?: string | null
}

export interface InvitesPluginConfig extends SitePluginOptions {
  /** The collection accounts are made in. Default `users`. */
  usersSlug?: CollectionSlug
  /** The users' field holding their roles (a `select` with `hasMany`). Default `roles`. */
  rolesField?: string
  /** The roles an invite can give, in the order the role picker lists them. */
  roles: InviteRole[]
  /** Whether `user` may invite someone to `role`. Nobody should be able to invite above themselves. */
  canInvite: (user: InviteUser | null | undefined, role: string) => boolean
  /** Whether `user` sees and manages every invite, not only their own. */
  isManager: (user: InviteUser | null | undefined) => boolean
  /**
   * Who is signed in, staff or not, so someone with an account can accept an invite into it.
   * Default: Payload's `req.user`.
   */
  currentUser?: (req: PayloadRequest) => Promise<InviteUser | null>
  /** The site's public origin, where invite links point. Accepts from any other origin are refused. */
  baseURL: () => string
  /** How long a new invite lasts. Default 7 days. */
  expiryDays?: number
  /** The longest anyone can make an invite last. Default 30 days. */
  maxExpiryDays?: number
  /** The admin sidebar group. Default `System`. */
  adminGroup?: string
  /** Reads the site's name, for the invite page's heading. Default "the site". */
  siteName?: (args: { payload: Payload; req: PayloadRequest }) => Promise<string>
}

export type ResolvedInvitesConfig = Required<Omit<InvitesPluginConfig, "enabled" | "disabled">> & {
  disabled: boolean
  enabled: (req: Pick<PayloadRequest, "payload">) => Promise<boolean>
}

/** A row of the invites collection, as the plugin reads it. */
export interface InviteDoc {
  id: number | string
  role: string
  token: string
  email?: string | null
  note?: string | null
  expiresAt: string
  revoked?: boolean | null
  acceptedAt?: string | null
  acceptedBy?: number | string | { id: number | string } | null
  createdBy?: number | string | { id: number | string } | null
}
