---
title: Interactive pages and whip counts
navTitle: Interactive pages
summary: An interactive page is a page of its own at /interactives, like a map that opens into courts and judges, or a whip count of a leadership vote that readers can play with.
publishedAt: 2026-12-27
heroImage: interactive-pages-hero.webp
heroAlt: A map of the federal courts, each circuit showing its judges as red and blue squares
audience: [editor]
---

An **interactive page** lives at `/interactives/<slug>` and is drawn by code, from data that isn't written in the admin. There are two kinds:

- **Drilldown maps**, like the federal courts: an overview map whose regions open into their children and records. A researcher's data feed keeps the numbers current.
- **Whip counts**: a leadership vote tracked voter by voter, with each person's public position and its source.

## Reading

On a drilldown map, clicking a region opens what's inside it, down to its records. A shared link shows a card of the overview map, each region shaded by who holds the most seats in it.

On a whip count, readers see how many have publicly backed each candidate, one block per voter. Clicking a block opens that person's statement and its source. Readers can also draft their own guess of how the vote breaks, one voter or one group at a time. Their guess stays in their browser, and nobody else sees it. When the vote has a date, the page counts down to it, and when the count is checked on a schedule, it says when the next check is in the reader's own time. A button saves the count as a picture to share, and a shared link shows a card with the current count.

## Editing

Interactive pages are under **Interactives → Interactives**. Editors own the words around the data:

- **Title**, **Intro** (the standfirst above it) and **Sources / Attribution**.
- **Methodology**: how the count or map was made.
- **Profile**: which kind of page it is. Profiles are added in code, so pick the one a developer set up.
- An **SEO** tab, like an article's. A whip count draws its own link preview card, which replaces the meta image. A drilldown map draws a card of its map too, but a meta image picked here wins over it.

The data lives on the **Snapshots** tab of **Interactives**, one snapshot per interactive.

### Drilldown data

The feed is read every day. Each time the data changes, a new draft snapshot appears, and readers keep the last published one until an editor publishes the new one. To skip that step, tick **Auto-publish new snapshots** on the interactive's **Data feed** tab. Untick **Enabled** there to freeze the data where it is. A drilldown's snapshot can't be edited by hand: the feed is the source of truth.

### Whip count data

A whip count's snapshot is edited by hand, row by row: each voter's position, their statement, its source, and tags. To replace the whole count at once, use **Edit as JSON** and paste it in. Saving checks it and says what's wrong.

A job outside the site can also keep a count current. Its updates arrive as drafts for an editor to publish, unless **Auto-publish new snapshots** is ticked. While an editor has the snapshot open, updates wait, so close it when you're done.

## Admin

Interactive pages are an experiment: with **Interactive pages** off in [Settings](/docs/system/settings), they return "not found", and the daily feed read skips.
