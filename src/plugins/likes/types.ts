import type {
  Access,
  CollectionSlug,
  FieldAccess,
  GlobalSlug,
  Payload,
  PayloadRequest,
} from "payload"

import type { DocSummary } from "@/utilities/publishedDocs"
import type { SitePluginOptions } from "@/utilities/registerPlugin"

/** A row of the users collection, as Payload returns it. */
export type LikesUser = Record<string, unknown> & { id: number | string }

export interface LikesPluginConfig extends SitePluginOptions {
  /** The collection that's liked. Default `articles`. Only its published documents take likes. */
  targetSlug?: CollectionSlug
  /** The collection the people who like are in. Default `users`. */
  usersSlug?: CollectionSlug
  /** The global the settings are a tab on. Default `site-settings`. */
  settingsSlug?: GlobalSlug
  /**
   * Who is asking: a row of `usersSlug`, or null when nobody is signed in. Readers needn't be
   * Payload's `req.user`.
   */
  currentUser: (req: PayloadRequest) => Promise<LikesUser | null>
  /** Who can see in the admin who liked what. */
  readers: Access
  /** Who sees and changes the settings, and anyone's default for new documents. */
  admins: Access
  /** Who turns a document's likes on or off. */
  likesEditors: FieldAccess
  /** Whether a user creates documents, so their account offers a default. Default everyone. */
  writes?: (user: Partial<LikesUser>) => boolean
  /** How many likes a document needs before its count shows, where counts do. Default 3. */
  showCountFrom?: number
}

export type ResolvedLikesConfig = Required<Omit<LikesPluginConfig, "disabled" | "enabled">> & {
  enabled: (payload: Payload) => Promise<boolean>
}

/** What `GET` and `POST /api/likes/:id` answer. */
export interface Likes {
  /** How many people like it, or null while the count is hidden or too low to show. */
  count: number | null
  /** Whether the person asking likes it. */
  liked: boolean
  signedIn: boolean
}

/** What `GET /api/likes/mine` answers. */
export interface MyLikes {
  /** The published articles the reader liked last, newest first. */
  articles: (DocSummary & { likedAt: string })[]
}
