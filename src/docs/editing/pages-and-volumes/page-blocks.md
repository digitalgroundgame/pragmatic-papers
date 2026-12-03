---
title: Build a page from blocks
navTitle: Page blocks
summary: "Pages are stacked from blocks: text columns, calls to action, media, volume lists, article grids and more. Here's what each is for."
publishedAt: 2025-06-26
revisedAt: 2026-12-06
heroImage: page-blocks-hero.webp
heroAlt: A Call to Action block inviting readers to get every volume in their inbox
audience: [admin]
---

A page under **Pages** has a **Hero** tab for the top of the page and a **Content** tab where you stack blocks in **Layout**. Click **Add Layout** to add one, and drag blocks to reorder them.

## The blocks

- **Content**: text in columns. Choose the block's **Width** (_Narrow_, _Wide_ or _Full_), then add columns and give each a **Size** (_One Third_, _Half_, _Two Thirds_ or _Full_). Columns can hold a Call to Action, Newsletter Signup or Merch block inside the text.
- **Call to Action**: a short message with up to two buttons, for "Subscribe", "Donate" and the like.
- **Media**: one photo or video ([more](/docs/writing/blocks/media-block)).
- **Volume View**: a list of volumes. Add **Intro Content** above it, then either show the latest from the collection (set a **Limit**) or choose **Individual Selection** and pick them.
- **Collection Grid**: articles and volumes in a designed arrangement ([more](/docs/editing/pages-and-volumes/collection-grid)).
- **Timeline**: dated events ([more](/docs/writing/blocks/timeline-block)).
- **Merch**: products from the store ([more](/docs/editing/pages-and-volumes/merch-block)).
- **Feed list**: the site's RSS feeds or its sitemaps, each with its address. The links keep themselves up to date; you write only the heading and introduction. The **Feeds and sitemaps** page (`/feeds`, linked from the footer) is made of two of these, one for the feeds and one for the sitemaps.
- **Topics list**: every topic, as tiles with their article counts. The **Topics** page (`/topics`) is made of it.
- **Contributors** and **Newsletter Signup** each have their own doc.

## The site's own pages

The **Topics** and **Articles** pages belong to routes of the site, which find them by the **Site page** in the sidebar. Their address is fixed and they can't be deleted, but you edit them like any other page, plus a tab or two:

- **Aside** (Topics page): the panels beside the list of topics, like Most read or Latest volume. Add a Panel for each, drag them into order, and give one a heading of your own if you like. Leave it empty for none.
- **Template** (both): what every page in the section shows. On the Topics page, the panels beside each topic's articles, unless a topic has its own ([more](/docs/writing/articles/topics)); leave it empty for none. On the Articles page, the panels at the end of every article, beside the recommended articles. A deploy creates the Articles page as an unpublished draft whose template holds Most read this week, Latest volume and Browse topics, and articles end with those until it is published.

## Before publishing

Pages autosave as drafts like articles do. Use **Live Preview** to check the layout at different widths before you publish, especially multi-column Content blocks on a phone.
