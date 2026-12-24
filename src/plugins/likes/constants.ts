/** One row per signed-in reader per document they like. */
export const LIKES_SLUG = "article-likes"

/** The admin's settings for likes. */
export const SETTINGS_SLUG = "like-settings"

/** The field the plugin adds to each document that can be liked. */
export const ALLOW_LIKES_FIELD = "allowLikes"

/** The field it adds to users: what `ALLOW_LIKES_FIELD` starts as on documents they create. */
export const DEFAULT_ALLOW_LIKES_FIELD = "defaultAllowLikes"

/** Where the page reads and changes a document's likes, under Payload's API route. */
export const LIKES_PATH = "/likes"

/** Where readers see counts, one shows once a document has this many likes. */
export const DEFAULT_SHOW_COUNT_FROM = 3
