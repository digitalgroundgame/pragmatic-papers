export const COMMENTS_SLUG = "comments"
export const VIOLATIONS_SLUG = "comment-violations"

/** The group on the settings global that holds the plugin's settings. */
export const SETTINGS_GROUP = "comments"

/** What the settings hold until an admin saves it. */
export const DEFAULT_SETTINGS = {
  maxDepth: 5,
  violationThreshold: 3,
  violationWindowDays: 30,
  maxLinks: 2,
  blockDuplicates: true,
  requireVerifiedEmail: false,
} as const

/** A comment's status. Only `published` is shown to everyone. */
export const COMMENT_STATUSES = ["published", "auto-hidden", "hidden", "deleted"] as const

/** Where a violation came from. */
export const VIOLATION_SOURCES = ["check", "moderator", "block"] as const

/**
 * The field the plugin adds to the authors collection: when the author's earliest published
 * comment was posted, or empty while they have none. The First comment and New commenter
 * marks read it, so a thread asks nothing more of the database for them.
 */
export const FIRST_COMMENTED_FIELD = "firstCommentedAt"
