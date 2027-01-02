import type { Payload } from "payload"

import { admin, editor } from "@/access/collections"
import { hasRole, STAFF_ROLES } from "@/access/roles"
import { followAward, givesField } from "@/collections/OwnedPieces/fromAchievements"
import { rewardsOf } from "@/collections/OwnedPieces/rewardsOf"
import type { User } from "@/payload-types"

import { type AchievementsPluginConfig, achievementsReader } from "./achievements"
import { FIRST_COMMENTED_FIELD } from "./comments/constants"
import { discussedArticle } from "./discussedArticle"
import { ssoOptions } from "./signIn"
import { getSignedInUser } from "./sso"

/**
 * The achievements plugin's options. The comments plugin (the badge beside a commenter's name),
 * the deploy and the seed (the achievements a site starts with) read achievements with them
 * too, so they live here rather than inline in `plugins`.
 */
export const achievementsOptions: AchievementsPluginConfig = {
  // Read from the database on each request, like the comments switch, so switching it off
  // takes every badge away at once.
  enabled: async (payload: Payload) =>
    (await payload.findGlobal({ slug: "plugins", depth: 0 })).switches?.achievements === true,
  currentUser: (req) => getSignedInUser(req, ssoOptions),
  // The sso plugin's field: true once Google or Discord verified the address.
  isVerified: (user) => user.emailVerified === true,
  // Every account counts towards a first-members achievement, readers and staff alike.
  isMember: (user) => hasRole(user as unknown as User, ["member", ...STAFF_ROLES]),
  userFields: ["emailVerified", "roles"],
  // The seeded Early member: the first 1000 accounts, in sign-up order.
  earlyMemberLimit: 1000,
  moderators: editor,
  admins: admin,
  // A volume counts as read once every article in it is.
  reading: {
    articlesSlug: "articles",
    groups: { slug: "volumes", field: "articles", numberField: "volumeNumber" },
    topics: { slug: "topics", field: "topics", nameField: "name" },
    narrationField: "narration",
  },
  firstCommentField: FIRST_COMMENTED_FIELD,
  discussedArticle,
  rewardsOf,
  achievementFields: [givesField],
  onAward: followAward,
}

/** Achievements, as the comments plugin and the deploy ask for them. */
export const readerAchievements = achievementsReader(achievementsOptions)
