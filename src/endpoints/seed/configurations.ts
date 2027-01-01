import type { Experiment } from "@/globals/SiteSettings/isExperimentEnabled"

/**
 * A seeded user to view a page as, `<login>@example.com`. Staff sign in with `password123`;
 * `member` has no password and gets a session from `/next/member-session`.
 */
export const SEED_LOGINS = [
  "admin",
  "chiefeditor",
  "editor",
  "writer1",
  "writer2",
  "narrator",
  "member",
] as const
export type SeedLogin = (typeof SEED_LOGINS)[number]

/** One page of the local seed worth opening to check the site. */
export interface SeededPage {
  /** Short id, unique, for naming the page in a check. A path can be listed once per `as`. */
  name: string
  /** Where it is on the site. */
  path: string
  /** What it shows, in a line. */
  shows: string
  /** The help docs it illustrates, as their paths under /docs (`content/footnotes`). */
  docs: readonly string[]
  /** Who to view it as; a signed-out reader when absent. */
  as?: SeedLogin
  /** Experiments it needs on; the full seed turns every one on. */
  experiments?: readonly Experiment[]
}

/**
 * Every page `seed()` makes that's worth opening to check a change: the seed's map, for people
 * and for sessions verifying their work. `__tests__/configurations.test.ts` keeps it honest
 * against the help docs, and `tests/integration/seed.test.ts` against what the seed creates.
 */
export const SEEDED_PAGES: readonly SeededPage[] = [
  {
    name: "home",
    path: "/",
    shows: "Collection Grid home with a full-width Merch block",
    docs: ["site/pages", "store/merch"],
  },
  {
    name: "articles",
    path: "/articles",
    shows: 'Articles page; its Template\'s panels ("In the latest volume" first) end every article',
    docs: ["site/pages"],
  },
  {
    name: "topics",
    path: "/topics",
    shows: "Topics list with its Aside",
    docs: ["content/topics", "site/pages"],
  },
  {
    name: "topic",
    path: "/topics/philosophy",
    shows: "One topic's articles beside the Topics page's Template (\"Who writes here\" first)",
    docs: ["content/topics"],
  },
  {
    name: "topic-own-aside",
    path: "/topics/politics",
    shows: "A topic with panels of its own instead of the Template",
    docs: ["content/topics"],
  },
  {
    name: "topic-no-aside",
    path: "/topics/epistemology",
    shows: "A topic that turned its panels off",
    docs: ["content/topics"],
  },
  {
    name: "volumes",
    path: "/volumes",
    shows: "Volume View of every volume",
    docs: ["content/volumes"],
  },
  {
    name: "volume",
    path: "/volumes/3",
    shows: "A volume with an editor's note",
    docs: ["content/volumes"],
  },
  {
    name: "about",
    path: "/about",
    shows: "Content and Contributors blocks",
    docs: ["site/pages"],
  },
  {
    name: "support",
    path: "/support",
    shows:
      "Landing page: high-impact hero, Call to Action, Newsletter Signup, Merch; header Donate links here",
    docs: ["site/pages", "store/merch"],
  },
  { name: "contact", path: "/contact", shows: "A Form block", docs: ["site/pages"] },
  { name: "feeds", path: "/feeds", shows: "An editor-written page of links", docs: ["site/pages"] },
  {
    name: "rich-text",
    path: "/articles/rich-text-showcase",
    shows: "Headings, lists, quotes, tables and links in an article",
    docs: ["getting-started/editor"],
  },
  {
    name: "long-form",
    path: "/articles/how-a-judicial-nomination-reaches-the-floor",
    shows:
      "A long explainer: table of contents, footnotes and Sources, math, narration, a four-author byline, and a comment thread a member started with the writer's reply marked",
    docs: [
      "content/footnotes",
      "content/math",
      "content/narration",
      "content/table-of-contents",
      "community/comments",
    ],
    experiments: ["tableOfContents"],
  },
  {
    name: "news-brief",
    path: "/articles/committee-schedules-markup-after-week-of-delays",
    shows: "A news brief published today: an update banner, social embeds and a timeline",
    docs: ["content/blocks"],
  },
  {
    name: "technical-note",
    path: "/articles/how-we-weight-the-poll-average",
    shows: "A methods note: a warning banner, inline math and code in two languages",
    docs: ["content/blocks", "content/math"],
  },
  {
    name: "imported-legacy",
    path: "/articles/notes-from-the-first-volume-an-early-post",
    shows: "An early post: old social embed blocks, a Substack link and a date years back",
    docs: ["content/blocks", "getting-started/publishing"],
  },
  {
    name: "picture-essay",
    path: "/articles/a-week-on-the-campaign-trail-in-pictures",
    shows: "A picture essay: media and collages, captions and the lightbox's edge cases",
    docs: ["content/media", "content/blocks"],
  },
  {
    name: "table-of-contents",
    path: "/articles/finding-your-way-table-of-contents",
    shows: "A table of contents listing every kind of block it can",
    docs: ["content/table-of-contents"],
    experiments: ["tableOfContents"],
  },
  {
    name: "whip-count-article",
    path: "/articles/whip-counts-draft-your-own-leadership-vote",
    shows: "An article linking to a whip count",
    docs: ["interactives/interactive-pages"],
  },
  {
    name: "whip-count",
    path: "/interactives/senate-majority-leader-2026",
    shows: "A whip count interactive",
    docs: ["interactives/interactive-pages"],
    experiments: ["interactives"],
  },
  {
    name: "maps",
    path: "/articles/missouri-shifting-margins-119-120-congressional-maps",
    shows: "Interactive Map blocks",
    docs: ["interactives/maps"],
  },
  {
    name: "federal-courts",
    path: "/interactives/federal-courts",
    shows: "A drilldown interactive page",
    docs: ["interactives/interactive-pages"],
    experiments: ["interactives"],
  },
  {
    name: "contributor",
    path: "/contributors/teagan-wordsmith",
    shows: "A writer's contributor page: bio, socials and articles",
    docs: ["getting-started/profile"],
  },
  { name: "docs", path: "/docs", shows: "The help docs home", docs: [] },
  {
    name: "member-account",
    path: "/account",
    shows: "A member's account page: their card, what they've read, and their settings",
    docs: ["community/sign-in", "community/achievements"],
    as: "member",
    experiments: ["cardDesigner"],
  },
  {
    name: "member-comments",
    path: "/articles/how-a-judicial-nomination-reaches-the-floor",
    shows: "The Like button and the comment box, signed in as a member who started the thread",
    docs: ["community/comments", "community/likes"],
    as: "member",
  },
  {
    name: "admin-dashboard",
    path: "/admin",
    shows: "The admin as an editor",
    docs: ["getting-started/editor"],
    as: "editor",
  },
  {
    name: "admin-articles",
    path: "/admin/collections/articles",
    shows: "A writer's article list: a draft, a shared draft, edits pending, scheduled, taken down",
    docs: ["getting-started/publishing"],
    as: "writer1",
  },
  {
    name: "admin-articles-shared",
    path: "/admin/collections/articles",
    shows: "The draft a second writer is credited on, which they can edit",
    docs: ["getting-started/publishing"],
    as: "writer2",
  },
  {
    name: "admin-articles-editor",
    path: "/admin/collections/articles",
    shows: "Every article in every state, with an editor's publish and unpublish",
    docs: ["getting-started/publishing"],
    as: "editor",
  },
  {
    name: "admin-trash",
    path: "/admin/collections/articles/trash",
    shows: "An article in the trash, to restore or delete for good",
    docs: ["content/trash"],
    as: "editor",
  },
  {
    name: "admin-suggestions",
    path: "/admin/collections/suggestions",
    shows:
      "Two articles with the editor's suggestions, one after two rounds with writer1; the notices are in the bell",
    docs: ["content/suggestions"],
    as: "editor",
    experiments: ["suggestions"],
  },
]
