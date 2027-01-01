---
title: Run a popup with Campaigns
navTitle: Campaigns
summary: A campaign is a popup that asks readers for one thing, such as signing up for the newsletter. Editors choose what it says, who sees it, where and when.
publishedAt: 2027-01-06
heroImage: campaigns-hero.webp
heroAlt: The Campaigns list in the admin, with a newsletter campaign above one about the reader's card
heroFocus: 0 50
audience: [editor]
---

A **campaign** opens a panel over the bottom of the page that asks the reader for one thing. Scrolling stops until they answer or close it.

![A campaign's popup over the Articles page, with a heading, a line of text, a Design your card button and a No thanks button, and the reader's card hanging over the top of the panel](campaigns-message.webp)

## Editing

### Making one

1. Open **Site → Campaigns** and click **Create New**.
2. Give it a name. Only editors see it.
3. Under **Shows**, pick what it asks. **Newsletter sign-up** is the form, ready made. **Message with a button** is a heading, a line of text and a button you write, linked to a page here or any address. **Message beside the reader's card** adds a picture of their own card, described below.
4. Under **Who sees it**, pick readers who aren't signed in, signed-in readers, or everyone.
5. Under **Popup**, pick which parts of the site it opens on, how long a reader is there before it does, and how long it stays away once they close it.
6. Publish it. It starts running straight away.

A popup never opens on the sign-in, account, search or help pages, and a visitor from a search engine doesn't see one until their second page. It also waits while someone is typing or has a menu open.

### The reader's card

**Message beside the reader's card** opens with a card hanging over the page, with the reader's own name, picture, reading and achievements on a sample design. It comes together piece by piece as the popup opens, then floats. It leans with an Android phone, or towards the mouse on a computer. Someone whose device asks for less motion gets the finished card, still.

Only signed-in readers who haven't designed their card see it, so there's no **Who sees it** to pick. It needs **Card designer** on in **System → Settings → Experiments**.

### Starting and stopping

A campaign runs while it's published. Unpublish it to stop it. To start or stop it later, open the menu beside the **Publish** button, choose **Schedule Publish**, and pick **Publish** or **Unpublish** and a time. Schedule both to run it between two dates. It changes within about five minutes of the time you pick. Publish or discard any unfinished changes first: a campaign with a required field left blank can't stop on schedule.

### When there are several

Readers see one popup at a time. If two are meant for the same reader, the one higher in the list goes first, so drag the most important to the top. After closing one, a reader sees no other for a day.

### When it stops asking

Closing a popup puts it away for the number of days you set. Following a message's button puts it away for good, and so does subscribing to the newsletter or answering _I already get it_. Each browser remembers its own answers, so someone may see a popup again on another device.

A message whose button links to a page that's unpublished doesn't show.

## Admin

Campaigns run while **Campaigns** is on in **System → Settings → Experiments** ([Settings](/docs/system/settings)). While it's on, the **Newsletter popup** switch does nothing, so publish a newsletter campaign before turning it on if you want to keep that popup.

Google Analytics counts how often a message is shown, dismissed and clicked as `campaign_popup`, and the newsletter's popup as `newsletter_popup`.
