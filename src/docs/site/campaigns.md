---
title: Run a popup with Campaigns
navTitle: Campaigns
summary: A campaign is a popup that asks readers for one thing, such as signing up for the newsletter. Editors choose what it says, who sees it, where and when.
publishedAt: 2027-01-06
heroImage: campaigns-hero.webp
heroAlt: The Campaigns list in the admin, with a newsletter campaign above one about topics
heroFocus: 0 50
audience: [editor]
---

A **campaign** opens a panel over the bottom of the page that asks the reader for one thing. Scrolling stops until they answer or close it.

![The newsletter campaign's popup over the Articles page, with a heading, an email field, a Sign Up button, a No thanks button and an I already get it button](campaigns-message.webp)

## Editing

### Making one

1. Open **Site → Campaigns** and click **Create New**.
2. Give it a name. Only editors see it.
3. Under **Shows**, pick what it asks. **Newsletter sign-up** is the form, ready made. **Message with a button** is a heading, a line of text and a button you write, linked to a page here or any address.
4. Under **Who sees it**, pick readers who aren't signed in, signed-in readers, or everyone.
5. Under **Popup**, pick which parts of the site it opens on, how long a reader is there before it does, and how long it stays away once they close it.
6. Publish it. It starts running straight away.

A popup never opens on the sign-in, account, search or help pages, and a visitor from a search engine doesn't see one until their second page. It also waits while someone is typing or has a menu open.

### On a page instead

An admin can add a **Campaign** block to a page's layout ([Pages](/docs/site/pages)), and it shows the same campaigns there: the first one in the list that's for the reader. It stays after they close the popup, and goes once they've done what it asks. To show a campaign only in blocks, leave **Where it opens** empty.

### Starting and stopping

A campaign runs while it's published. Unpublish it to stop it. To start or stop it later, open the menu beside the **Publish** button, choose **Schedule Publish**, and pick **Publish** or **Unpublish** and a time. Schedule both to run it between two dates. It changes within about five minutes of the time you pick. Publish or discard any unfinished changes first: a campaign with a required field left blank can't stop on schedule.

### When there are several

Readers see one popup at a time. If two are meant for the same reader, the one higher in the list goes first, so drag the most important to the top. After closing one, a reader sees no other for a day.

### When it stops asking

Closing a popup puts it away for the number of days you set. Following a message's button puts it away for good, and so does subscribing to the newsletter or answering _I already get it_. Each browser remembers its own answers, so someone may see a popup again on another device.

A message whose button links to a page that's unpublished doesn't show.

## Admin

Campaigns run while **Campaigns** is on in **System → Settings → Experiments** ([Settings](/docs/system/settings)). While it's on, the **Newsletter popup** switch does nothing, so publish a newsletter campaign before turning it on if you want to keep that popup.

Google Analytics counts how often a message is shown, dismissed and clicked as `campaign_popup`, clicks, sign-ups and _I already get it_ answers from a page's block as `campaign_block`, and the newsletter's popup as `newsletter_popup`.
