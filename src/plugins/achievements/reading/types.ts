import type { Access, CollectionSlug, Payload, PayloadRequest } from "payload"

import type { DocSummary } from "@/utilities/publishedDocs"

/** A row of the users collection, as Payload returns it. */
export type ReadingUser = Record<string, unknown> & { id: number | string }

/** What the page says about a read, beside the article. */
export interface ReadDetails {
  /** The reader's calendar day, `YYYY-MM-DD`. */
  day: string
  /** The hour on their clock, 0 to 23. Null when the page didn't say. */
  hour: number | null
  /** They reached the end of the text. */
  finished: boolean
  /** They heard its narration. */
  listened: boolean
}

/** Collections that group the articles: a volume is read once every article in it is. */
export interface ReadingGroups {
  /** The collection, e.g. `volumes`. Only its published documents count. */
  slug: CollectionSlug
  /** Its `hasMany` relationship to the articles. */
  field: string
  /** Its number field, for "Volume 3". */
  numberField?: string
}

/** The topics an article is about, which a reader can read across. */
export interface ReadingTopics {
  /** The collection, e.g. `topics`. */
  slug: CollectionSlug
  /** The articles' `hasMany` relationship to it. */
  field: string
  /** Its name field. */
  nameField: string
}

/** What readers read and how often they visit: the achievements plugin's `reading` option. */
export interface ReadingOptions {
  /** The collection that's read. Default `articles`. Only its published documents count. */
  articlesSlug?: CollectionSlug
  /** Groups of articles a reader can finish, for the account page's totals. */
  groups?: ReadingGroups
  /** For achievements earned by reading across topics. */
  topics?: ReadingTopics
  /** The articles' field that's filled when one has narration. */
  narrationField?: string
}

/** The achievements plugin's options as reading uses them, with defaults filled in. */
export interface ResolvedReadingConfig {
  usersSlug: CollectionSlug
  articlesSlug: CollectionSlug
  groups?: ReadingGroups
  /** Who is asking: a row of `usersSlug`, or null when nobody is signed in. */
  currentUser: (req: PayloadRequest) => Promise<ReadingUser | null>
  /** Who can see the reads and visits in the admin. */
  readers: Access
  /** Off in code: the schema stays, nothing is recorded. */
  disabled: boolean
  /** Whether it records right now: the achievements switch. */
  enabled: (payload: Payload) => Promise<boolean>
  /** Awards what reading earns, after each new read and the first time one is finished or heard. */
  onRead: (req: PayloadRequest, user: ReadingUser["id"]) => Promise<void>
}

/** How far a reader is through a group of articles (a volume). */
export interface GroupProgress {
  title: string
  href: string
  /** Null for a group with no number, such as a special edition. */
  number: number | null
  articles: number
  read: number
  /** Its first unread article that's published. */
  next: DocSummary | null
}

/** What `GET /api/reading/mine` answers. */
export interface MyReading {
  articlesRead: number
  /** Null when the site has no groups of articles. */
  volumesRead: number | null
  daysVisited: number
  /** Days in a row, up to today or yesterday; 0 once it's broken. */
  currentStreak: number
  longestStreak: number
  /**
   * The volumes they've started and not finished, the last one read from first. Null when the
   * site has no groups of articles.
   */
  volumes: GroupProgress[] | null
  /** The articles they read last, newest first. */
  recent: (DocSummary & { readAt: string })[]
}
