---
title: Settings, experiments and integrations
navTitle: Settings
summary: Settings names the site and switches beta features on, Integrations picks the accounts the ticker shows, and a few read-only pages report on the site. All under System.
publishedAt: 2026-10-18
revisedAt: 2027-01-06
heroImage: settings-hero.webp
heroAlt: "Experiments in Settings: Newsreel, Page transitions and Staff dashboard, each with its switch on"
heroFocus: 0 50
audience: [admin]
---

The pages under **System** run the site rather than fill it. Most are for admins.

## Admin

### The site's name

**System → Settings → General** holds the site's name. It's what search engines and link previews show, and what page titles, feeds, newsletters, account emails (their sender too), staff badges on comments and Discord posts call the site. A page title saved with an earlier name still shows it, unless that name was _The Pragmatic Papers_, which updates by itself.

The logo doesn't change with it, nor does the newsletter's sender, which is set where the site is hosted. Text an editor wrote stays too, such as a newsletter signup's heading or the privacy policy. Google News lists the site under this name too, so if you change it, change it in Google's Publisher Center as well.

### Experiments

Some new features arrive switched off. They're **experiments**: finished enough to try, but we want to see them working on staging before readers on the live site get them.

Open **System → Settings**, which only admins see. Its **Experiments** tab has one checkbox per feature, with a line saying what it covers:

- **Newsreel**: a reel of other articles at the end of every article.
- **Page transitions**: opening an article or volume fades the page in.
- **Newsletter popup**: a panel over the bottom of the page asks readers who aren't signed in to subscribe, and stops scrolling until they answer. It appears on the home page and on article, volume, topic and contributor pages, once a reader has been there for five seconds or scrolled a full screen, whichever comes first. Visitors from a search engine don't see it until their second page. Closing it hides it for 30 days; subscribing or answering _I already get it_ hides it for good.
- **Campaigns**: editors run popups, and the Campaign blocks on pages, from **Site → Campaigns**, and choose what each says, who sees it, where and when. While it's on, the Newsletter popup switch does nothing ([Campaigns](/docs/site/campaigns)).
- **Card designer**: readers design their own card at /account, from the pieces in **Content → Cards** that everyone can use ([Signing in](/docs/community/sign-in)).
- **Interactive pages**: the pages at `/interactives` ([Interactive pages](/docs/interactives/interactive-pages)).
- **Staff dashboard**: the admin dashboard starts each staff member on their role's widgets, such as My articles for writers. A _Switch to classic view_ button above it puts the collection cards back.
- **Suggestions**: editors can suggest changes to an article, writers can ask for help, and both can go back and forth until it's fixed ([Suggestions](/docs/content/suggestions)).
- **Article table of contents**: on unless someone turns it off ([Table of contents](/docs/content/table-of-contents)).

When an experiment is off, readers can't reach the feature on that site at all: its pages return "not found", its links and buttons don't appear, and any background job it runs skips. Saving Settings takes effect without a redeploy, and readers normally see the change on their next page load. A feature that's a plugin has its switch on **System → Plugins** instead ([Plugins](/docs/system/plugins)).

Once a feature has proved itself, its checkbox is removed in a later release and the feature is simply on.

### Comments and likes

The other tabs in **System → Settings** hold the rules for one feature each:

- **Comments**: how deep replies go, how many violations lock an account and for how long, how many links a comment can have, and whether commenting needs a verified email address ([Comments](/docs/community/comments)).
- **Likes**: whether readers see how many likes an article has ([Likes](/docs/community/likes)).

### Integrations

**System → Integrations** chooses whose accounts the ticker shows: up to 5 YouTube channels (when two are live at once, the first listed wins), Bluesky accounts, Substack publications and their post types, and X accounts. A table at the top shows which outside services are connected. Keys and passwords are never entered here; they're set where the site is hosted.

### Reports

- **System → Newsletter** shows the mailing list's subscriber counts, its newest sign-ups and its latest campaigns. There's nothing to edit.
- **System → Recommendations** shows the articles ranked by readers' engagement. It updates itself.

### Staging and the live site

Staging and the live site have separate databases, so each keeps its own settings. Ticking a box on staging changes nothing on the live site, and the reverse. Pull request previews start with staging's settings.
