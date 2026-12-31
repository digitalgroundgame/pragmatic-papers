/** One row per signed-in reader per document they like. */
export const LIKES_SLUG = "article-likes"

/** The group on the settings global that holds the plugin's settings. */
export const SETTINGS_GROUP = "likes"

/** The field the plugin adds to each document that can be liked. */
export const ALLOW_LIKES_FIELD = "allowLikes"

/** The field it adds to users: what `ALLOW_LIKES_FIELD` starts as on documents they create. */
export const DEFAULT_ALLOW_LIKES_FIELD = "defaultAllowLikes"

/** Where the page reads and changes a document's likes, under Payload's API route. */
export const LIKES_PATH = "/likes"

/** How many likes a document needs before readers see its count, where counts are shown. */
export const DEFAULT_SHOW_COUNT_FROM = 3
