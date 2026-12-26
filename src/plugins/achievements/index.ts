import type { CollectionConfig, Payload, PayloadRequest } from "payload"

import { isPluginOn, registerPlugin } from "@/utilities/registerPlugin"

import { seedAchievements } from "./award"
import { achievementsCollection, awardsCollection, awardsJoinField } from "./collection"
import { DEFAULT_EARLY_MEMBER_LIMIT } from "./constants"
import { awardOnMembership, deleteUsersAwards } from "./hooks/users"
import { achievementsFor, badgesFor } from "./read"
import { resolveReadingConfig, withReading } from "./reading"
import type {
  AchievementBadge,
  AchievementUser,
  AchievementsPluginConfig,
  HeldAchievement,
  ResolvedAchievementsConfig,
} from "./types"

export { RULES } from "./rules"
export type { MyReading, ReadingGroups, ReadingOptions } from "./reading/types"
export type { MyAchievements } from "./endpoints/mine"
export type {
  AchievementBadge,
  AchievementDoc,
  AchievementRule,
  AchievementUser,
  AchievementsPluginConfig,
  HeldAchievement,
} from "./types"

/** The plugin's options with their defaults filled in. */
export const resolveAchievementsConfig = (
  options: AchievementsPluginConfig,
): ResolvedAchievementsConfig => ({
  usersSlug: "users",
  isVerified: (user) => user.emailVerified === true,
  userFields: ["emailVerified", "roles"],
  earlyMemberLimit: DEFAULT_EARLY_MEMBER_LIMIT,
  adminGroup: "Content",
  reading: {},
  ...options,
  disabled: options.disabled === true,
  enabled: async (payload) => !options.disabled && (await isPluginOn(options.enabled, payload)),
})

/**
 * What the rest of the site asks the achievements plugin, with the options it was installed
 * with: the badge beside each name (for comments), each user's achievements (for public
 * pages), and the achievements a site starts with, which a deploy creates once.
 */
export function achievementsReader(options: AchievementsPluginConfig): {
  badgesFor: (
    users: AchievementUser[],
    req: PayloadRequest,
  ) => Promise<Map<string, AchievementBadge>>
  heldBy: (payload: Payload, user: AchievementUser) => Promise<HeldAchievement[]>
  seed: (payload: Payload) => Promise<string[]>
} {
  const config = resolveAchievementsConfig(options)
  return {
    badgesFor: (users, req) => badgesFor(req.payload, users, config, req),
    heldBy: async (payload, user) =>
      (await achievementsFor(payload, [user], config)).get(String(user.id)) ?? [],
    seed: (payload) => seedAchievements(payload, config),
  }
}

/**
 * Readers' achievements, defined by editors in the admin, each earned by a rule in code: a fact
 * about the account (Verified), being one of the first members (Early member), or given by
 * hand. Each can show a badge beside the holder's name on comments. Moderators give and revoke
 * them from a user's record, with a reason, and the row stays as a record. While it's on, it
 * also keeps what signed-in readers read and the days they visit (`reading/`), for reading
 * achievements to count. Switched off, no achievement shows anywhere and nothing is recorded,
 * but first-members achievements are still awarded, so the order holds when it's switched on.
 */
export const achievementsPlugin = registerPlugin<AchievementsPluginConfig>({
  slug: "achievements",
  manifest: {
    name: "Achievements",
    source: "src/plugins/achievements",
    description:
      "Readers' achievements, defined by editors in Content → Achievements and earned by rules in code (Verified, Early member, or given by hand), with a badge beside their name on comments. Moderators give and revoke them from a user's record. Keeps the articles signed-in readers read to the end and the days they visit, for reading achievements.",
    beta: { info: "Achievements are in beta: we're still trying them out, so they may change." },
    switch: {
      label: "Achievements",
      description:
        "Badges beside readers' names on comments, achievements and reading totals on their account page, and recording what signed-in readers read. First-members achievements are still awarded while it's off.",
      defaultValue: false,
    },
    privacy: {
      readers: [
        {
          data: "Your achievements",
          purpose:
            "Which achievements you've earned and when, to show them on your account page and beside your comments.",
          stored: "Kept in our database. Anyone can see the badge beside your comments.",
          kept: "Until you delete your account. Some have a limited number, so we keep a record that one was given, without your name.",
          control: "They're deleted with your account.",
        },
        {
          data: "What you read while signed in",
          purpose:
            "Which articles you read to the end and the days you visit, to count towards achievements.",
          stored: "Kept in our database. Only you and our admins can see it.",
          kept: "Until you delete your account.",
          control: "Your account page shows the totals. The list is deleted with your account.",
        },
      ],
      storage: [
        {
          name: "pp:reading:visit-day",
          purpose: "Remembers that today's visit was counted.",
          lasts: "Until you clear it",
        },
      ],
    },
  },
  plugin: ({ config, plugins: _plugins, ...options }) => {
    const achievements = resolveAchievementsConfig(options)
    const collections = (config.collections ?? []).map((existing): CollectionConfig => {
      if (existing.slug !== achievements.usersSlug || achievements.disabled) return existing
      return {
        ...existing,
        fields: [...existing.fields, awardsJoinField(achievements)],
        hooks: {
          ...existing.hooks,
          afterChange: [...(existing.hooks?.afterChange ?? []), awardOnMembership(achievements)],
          beforeDelete: [...(existing.hooks?.beforeDelete ?? []), deleteUsersAwards],
        },
      }
    })
    return withReading(
      {
        ...config,
        collections: [
          ...collections,
          achievementsCollection(achievements),
          awardsCollection(achievements),
        ],
      },
      resolveReadingConfig(achievements),
    )
  },
})
