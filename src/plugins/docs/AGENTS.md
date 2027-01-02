# Docs plugin

## Help docs and notifications

The help docs are written in `src/docs/`, mostly by Claude,
and each deploy keeps every site's copy in step with them; an editor can take a doc over and
rewrite it, and editors can write docs of their own in the admin (**Help → Docs**). Docs are the `docs` collection (`src/plugins/docs/`, the docs plugin), so they
can hold blocks and images like an article, and they nest in one tree (the nested
docs plugin, which the docs plugin applies): a group like Content has no parent and its docs
sit under it, so a doc is read at its place in the tree, `/docs/<group>/<slug>` (`docsTree` and
`docPaths` in `src/plugins/docs/sections.ts`). Editors may nest deeper. Slugs stay unique across
the docs, so the route reads the last segment and redirects (temporarily) any other path to the
doc's place now. The repo's docs sit where their folders put them; editors move their own by
picking a parent, and drag siblings into order (the collection is orderable). `/docs` shows the
home doc (`src/docs/home.md`), and `/docs/whats-new` lists every doc but the groups, newest
first; the bell leaves those out too. Each group is a doc of its own that introduces the docs
under it, which its page lists. The groups follow the admin sidebar's: Getting started, Content,
Site, Interactives, Store, System, plus Community (signing in, comments, likes, achievements);
`repoDocs.test.ts` checks every repo doc sits in one. A doc covers one feature. Its `## Reading`,
`## Writing`, `## Editing` and `## Admin` sections, in that order, speak to each kind of person,
and it has only the ones that apply; a doc for one kind of person needs none. Several small
pieces of one feature (the blocks of an article, of a page) share one doc, a section each.
Each doc ends with Previous and Next links in the sidebar's order.

Each deploy (`/next/revalidate-all`, on the app that migrates the database) runs
`syncRepoDocs`: it creates each doc in `src/docs/` the site doesn't have, published and
credited to the docs account (`author`, with `syncedFromRepo` set; `docsAccount.ts` makes the
account the first time, a member with an `.invalid` address and a thrown-away password, so no
one signs in as it), republishes a synced doc whose file, pictures or place in the tree changed
(`sourceHash`), or that isn't published, and unpublishes a synced doc the repo no longer has. It never touches a doc
a person writes, and a repo doc an editor deleted stays deleted (`seeded:docs:<slug>`).
A draft an earlier deploy seeded (it has a `sourceHash`) that nobody ever published becomes
synced. `pnpm dev:db-seed` runs the same sync. Synced docs are read-only in the admin
(`editorUnlessSynced`), though editors can delete one the repo dropped: the note atop one offers editors **Take over**
(`POST /api/docs/:id/take-over`), which makes them its author and leaves the published copy for
them to rewrite; deploys leave it alone from then on. Take over keeps the repo's Markdown for the
doc in Payload's key-value store (`doc-source:docs:<slug>`, `repoChanges.ts`), and each deploy
compares the repo's copy of a doc a person writes with it (`trackRepoChanges`): when it differs,
the diff from the kept copy sits beside it, one diff however many releases it spans, and the
doc's admin page shows it (**Repo updates**, `GET /api/docs/:id/repo-changes`) until an editor
dismisses it, which moves the kept copy up to the repo's. A doc taken over before copies were
kept starts from the copy the next deploy finds. The copy is kept by slug, so renaming a doc you
took over stops its repo updates. A doc an editor makes in the admin is
credited to them. Readers see the author as the doc's byline (`DocByline`): "By Claude" for a repo doc
(or "By <name>" when its front matter's `writtenBy` names who wrote it, by hand or with another
tool), or the name of the editor who wrote it or took it over; the bell shows the same after a repo
doc's date.

So a doc stays current, a change readers or staff will notice updates its doc in
`src/docs/` in the same PR: every `feat` PR does, unless nobody would notice it yet. The
**PR title** check fails one that doesn't, unless its description says why: `Docs: none, <reason>`. The folders mirror the
tree: each doc is `<slug>.md`, the docs under it are in a `<slug>/` folder beside it
(`src/docs/content/footnotes.md`), and its pictures sit beside it, each
named for the doc (`<slug>-hero.webp`, `<slug>-drawer.webp`). Siblings load in their
`order` (front matter), then by slug, when a site first gets them; the sync doesn't reorder
docs a site already has, so a doc added later lands after its siblings there.

A doc's front matter (`src/plugins/docs/docFile.ts`) holds its `title`, a
`navTitle` of 24 characters at most for the sidebar, a `summary` of a sentence
or two (the bell shows it), `publishedAt` (the day the release reaches
production; for a feature that shipped earlier, the day it did), `revisedAt`
when it changes later (shown as "Updated …" beside the date; the bell
keeps it under `publishedAt`), `heroImage` and `heroAlt` (1200×630, the bell's
thumbnail, the link preview's image and the banner above the doc's title; every doc but the
home doc and the groups needs one), `heroFocus` when the middle isn't the part to keep (the bell
crops the hero to about a square around it: `0 50` keeps the left side) and, for a
doc only some roles need, `audience` (e.g. `[editor]`; admins and chief editors
see every doc), `order`, its place among its siblings, and `writtenBy` when someone other than Claude wrote it. `audience` only decides who the bell tells: every published doc
is public at /docs, as the repo is. The body is Markdown the docs editor can
hold (headings, lists, bold, italic, inline code, links), plus pictures on a
line of their own, `![alt](<slug>-picture.webp)`, which become Media blocks.
Link to other pages by URL. A doc that describes a block shows it working, written as the
block's tag (each block's `jsx` converter, in its `markdown.ts`, which Payload's Markdown
import and export read; the tag is the block's slug):

| Tag                  | Where                                 | Body                                                     |
| -------------------- | ------------------------------------- | -------------------------------------------------------- |
| `<banner>`           | opening and closing tags on own lines | Markdown (bold, italic, links)                           |
| ` ```<language> `    | a fenced code block                   | the code                                                 |
| `<displayMathBlock>` | opening and closing tags on own lines | LaTeX                                                    |
| `<inlineMathBlock>`  | inside a sentence                     | LaTeX                                                    |
| `<footnote/>`        | inside a sentence, self-closing       | none                                                     |
| `<timeline>`         | opening and closing tags on own lines | one `- YYYY-MM-DD **Title**: description` line per event |

Their options:

| Tag                                       | Option        | Values                                                                     | Default      |
| ----------------------------------------- | ------------- | -------------------------------------------------------------------------- | ------------ |
| `<banner>`                                | `style`       | `info`, `warning`, `error`, `success`                                      | `info`       |
| code fence                                | language      | `typescript`, `javascript`, `css`                                          | `typescript` |
| `<displayMathBlock>`, `<inlineMathBlock>` | `description` | the formula in plain words, read aloud and used as its screen reader label | none         |
| `<footnote/>`                             | `note`        | the footnote's text (required)                                             | none         |
| `<footnote/>`                             | `url`         | a full `https://` link to its source                                       | none         |
| `<timeline>`                              | `title`       | text shown above the events                                                | none         |

```md
<banner style="warning">
**Correction, March 4:** The vote was held on March 2.
</banner>

The ratio is <inlineMathBlock description="a over b">\frac{a}{b}</inlineMathBlock>.<footnote note="Census Bureau, 2020." url="https://www.census.gov"/>
```

A doc's page lists its footnotes under Sources. Writers in the admin can't type or paste these
tags: the editor reads them only when it converts Markdown (sync, take-over, `docs:export`), so a
doc for writers tells them to insert blocks with **+** or `/` instead.

Other blocks (Media Collage, Social Embed, maps) can't be written in Markdown; link to a page
that shows them instead. A block you add a tag for joins `DOCS_BLOCKS` or `DOCS_INLINE_BLOCKS`
in `collection.ts`.
`src/plugins/docs/__tests__/repoDocs.test.ts` and `markdown.test.ts` check every
doc.

To draft one in the local admin instead (**Help → Docs**), `pnpm docs:export
<slug>` writes it into the folder its place in the tree names, copying the pictures
it uses beside it.

The bell lists each doc under its `publishedAt`, newest first.

Readers' pages and the
bell read docs through `unstable_cache` with the `docs` tag, which saving a doc
clears, along with the edge cache.

The bell beside the avatar in the admin header is the notifications plugin
(`src/plugins/notifications/`). Features plug into it with a
`NotificationSource` (`types.ts`): a type users can mute, and `itemsFor(user)`,
which decides who sees what (help docs come from `docsNotifications()`, staff
only). Register a source in `src/plugins/index.ts`. Something that happened to one
user (their article went live, `notifyAuthorsOnPublish`) is stored: `notify()` writes it to
the plugin's inbox collection (`inbox/`), once per user and key, and `inboxSource({ type })`
lists a user's own. Each user's read items and
muted types are kept in their Payload preferences (`payload-preferences`, key
`notifications`); items dated before the account was made don't count as
unread.

A doc can come with a guided tour of the admin (the tours plugin,
`src/plugins/tours/`): driver.js popovers that walk staff through the real
screens, page by page. Tours are code, in `TOURS` (`registry.ts`), and ship with
the release that changes the screens they point at, since their steps name
Payload's stable hooks (`#card-articles`, `.tabs-field__tabs`). A link from
`tourHref(key)` (`/admin?tour=<key>`) starts one; the step it's on is kept in
sessionStorage, so it carries on across page changes, and a step whose element
never appears ends it quietly. A doc names its tour in `tour`, and once the doc
is published the bell offers it as a **Show me** link (any
`NotificationItem` can, with `showMe`), and the doc's page as a button. After changing a screen
a tour points at, run the tour locally.

The three plugins are betas, each with its switch on **System → Plugins** (`isPluginEnabled`),
passed from `src/plugins/index.ts` through each plugin's `enabled` option, so
the plugins never read the switches themselves. With `docs` off, `/docs` pages 404,
their sitemap is empty and the bell leaves docs out (a source's `enabled`); the Docs collection stays,
so editors can write docs before it's switched on. With
`notifications` off there's no bell; with `tours` off, `TourGate` doesn't mount
the tour provider and no Show me button appears.

The bell is built from Payload's own components (Popup, Button, CheckboxInput, the gear), with
the rest styled in `NotificationsMenu.css` on Payload's theme variables. Its panel is as tall as
its items until it reaches the bottom of the screen, then they scroll between its heading and
footer. Payload's Popup closes on any click on a link or button in it; `data-popup-prevent-close`
keeps the panel open.

The admin's remaining shadcn components get Tailwind from `src/app/(payload)/shadcn.css`.
