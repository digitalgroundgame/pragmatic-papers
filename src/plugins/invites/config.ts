import type { CollectionSlug, Config } from "payload"

import { isPluginOn } from "@/utilities/registerPlugin"

import type { InvitesPluginConfig, ResolvedInvitesConfig } from "./types"

/** Where the resolved options are kept in the config's `custom`, for the invite page. */
export const CUSTOM_KEY = "invites"

/** The plugin's options with their defaults filled in. */
export const resolveInvitesConfig = (options: InvitesPluginConfig): ResolvedInvitesConfig => ({
  usersSlug: "users" as CollectionSlug,
  rolesField: "roles",
  expiryDays: 7,
  maxExpiryDays: 30,
  adminGroup: "System",
  siteName: async () => "the site",
  currentUser: async (req) => (req.user as never) ?? null,
  ...options,
  disabled: options.disabled === true,
  enabled: async (req) => !options.disabled && (await isPluginOn(options.enabled, req.payload)),
})

/** The resolved options the plugin was installed with, from the config. */
export const invitesConfigOf = (config: Pick<Config, "custom">): ResolvedInvitesConfig | null =>
  (config.custom?.[CUSTOM_KEY] as ResolvedInvitesConfig | undefined) ?? null
