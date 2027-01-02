---
title: Build a page from blocks
navTitle: Pages
summary: "Pages are stacked from blocks: text columns, calls to action, media, volume lists, article grids and more. Here's what each is for."
publishedAt: 2025-06-26
revisedAt: 2027-01-06
heroImage: pages-hero.webp
heroAlt: A Call to Action block inviting readers to get every volume in their inbox
heroFocus: 15 50
audience: [admin]
---

A page under **Pages** has a **Hero** tab for the top of the page and a **Content** tab where you stack blocks in **Layout**. Click **Add Layout** to add one, and drag blocks to reorder them.

## The blocks

- **Content**: text in columns. Choose the block's **Width** (_Narrow_, _Wide_ or _Full_), then add columns and give each a **Size** (_One Third_, _Half_, _Two Thirds_ or _Full_). Columns can hold a Call to Action, Newsletter Signup or Merch block inside the text.
- **Call to Action**: a short message with up to two buttons, for "Subscribe", "Donate" and the like.
- **Media**: one photo or video ([more](/docs/content/blocks)).
- **Volume View**: a list of volumes. Add **Intro Content** above it, then either show the latest from the collection (set a **Limit**) or choose **Individual Selection** and pick them.
- **Collection Grid**: articles and volumes in a designed arrangement (below).
- **Timeline**: dated events ([more](/docs/content/blocks)).
- **Merch**: products from the store ([more](/docs/store/merch)).
- **Topics list**: every topic, as tiles with their article counts. The **Topics** page (`/topics`) is made of it.
- **Contributors**, **Campaign** and **Newsletter Signup**: below.

## Collection Grid

The **Collection Grid** block is how pages like the home page feature articles and volumes in a designed arrangement.

1. Insert **Collection Grid**.
2. Choose a **Layout Preset**. The preset decides how many slots there are and how they're arranged, from a single featured story (_Bernoulli Left_ or _Bernoulli Right_) up to _Gauss 10_, which takes eight to ten.
3. Fill each slot under **Slots** with an **Article or Volume**. Each row is labelled with its place in the layout, such as _Left Column_. Drag rows to swap stories between places.

Only published articles and volumes are offered, newest first. Each slot can have a **Kicker** (a short label above the title, such as _Breaking_), **Show Byline** for the authors' names, and an **Override Title** for this spot only.

Picking a different preset adds or removes slots to match. Switching to a smaller preset drops the slots at the end, so move the stories you want to keep up first. Saving checks the count too, and says how many the preset needs if it's off.

![A Collection Grid block of article cards with titles and images](pages-collection-grid.webp)

## Contributors

The **Contributors** block lists people with their photo and bio, for a masthead or an "About us" page. Give the list a **Title**, such as _Editorial team_, then pick the **People** in the order they should appear.

Only staff and people with a public profile are offered, because each card links to that person's contributor page. The photo and bio come from each person's account, so update them there ([Your contributor page](/docs/getting-started/profile)).

![A Contributors block listing three people with their roles](pages-contributors-block.webp)

## Campaign

The **Campaign** block puts the campaigns editors run from **Site → Campaigns** in a page's layout, so the same ask can be a popup, a block or both. It has nothing to fill in. Each reader gets the first running campaign that's for them, until they do what it asks or answer _I already get it_ in the newsletter's popup, and then the next one. Readers with nothing left to be asked see no block at all. You count as signed in, so open the page in a private window to see one meant for readers who aren't ([Campaigns](/docs/site/campaigns)).

![A Campaign block between two rows of articles, with the newsletter campaign's heading and email field](pages-campaign-block.webp)

## Newsletter Signup

The **Newsletter Signup** block is a small form where readers enter their email and subscribe to the newsletter. Addresses go straight to our mailing list. Add it to a page's layout, or inside a Content block's text beside other columns, then set:

- **Heading**: _Newsletter Signup_ unless you change it.
- **Description**: a line on what subscribers get and how often.
- **Button Label**: _Subscribe_ unless you change it.
- **Notice**: small print under the form, such as a link to the privacy policy.

Readers see a confirmation once they're subscribed, or a message to try again if something went wrong. Signed-in readers can also subscribe and unsubscribe at [/account](/account). Admins see subscriber counts, the newest sign-ups and the latest campaigns under **System → Newsletter**.

![A Newsletter Signup block with an email field and Sign Up button](pages-newsletter-signup-block.webp)

## The site's own pages

The **Topics** and **Articles** pages belong to routes of the site, which find them by the **Site page** in the sidebar. Their address is fixed and they can't be deleted, but you edit them like any other page, plus a tab or two:

- **Aside** (Topics page): the panels beside the list of topics, like Most read or Latest volume. Add a Panel for each, drag them into order, and give one a heading of your own if you like. Leave it empty for none.
- **Template** (both): what every page in the section shows. On the Topics page, the panels beside each topic's articles, unless a topic has its own ([more](/docs/content/topics)); leave it empty for none. On the Articles page, the panels at the end of every article, beside the recommended articles. A deploy creates the Articles page as an unpublished draft whose template holds Most read this week, Latest volume and Browse topics, and articles end with those until it is published.

## The Privacy Policy page

A deploy creates a **Privacy Policy** page once, at `/privacy-policy`, as an unpublished draft. Its text covers what the site and the plugins switched on at that moment collect about readers and staff. A site that already has a page at that address keeps its own.

Before you publish it, read it through and replace the note at the end: say how to contact us, and check what the code can't know, such as how long Google Analytics and Sentry keep reports. After that the page is yours to edit. Switching a plugin on or off later doesn't change it, so update the page when you do.

## Before publishing

Pages autosave as drafts like articles do. Use **Live Preview** to check the layout at different widths before you publish, especially multi-column Content blocks on a phone.
