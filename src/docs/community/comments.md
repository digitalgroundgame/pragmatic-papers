---
title: Moderate comments
navTitle: Comments
summary: Readers sign in with Google, Discord or Destiny.gg to comment and reply under articles. Checks hold suspect comments for you, and accounts that keep breaking the rules lose commenting for a while.
publishedAt: 2026-10-18
revisedAt: 2026-12-27
heroImage: comments-hero.webp
heroAlt: A Comments section with a box to add one and a reader's comment below it
heroFocus: 0 50
audience: [writer, editor]
---

Under each article, readers can comment and reply to each other.

## Reading

Readers sign in with Google, Discord or Destiny.gg to comment ([Signing in](/docs/community/sign-in)). Staff comment with their own accounts, marked **Staff**. Each comment shows its author's name and picture, never their email address. Someone can post once every 20 seconds, up to 2,000 characters.

The speech bubble under an article's title jumps to its comments and shows how many there are.

Replies nest under the comment they answer. A comment a moderator removed leaves a note in its place, and its replies stay.

## Writing

**Comments**, in your article's sidebar, sets whether it takes them: **Open**, **Locked** (readers can read the comments but not add any) or **Off**. To start all your new articles with one of these, open your account (your picture, at the top right of the admin) and choose it in **Comments on my new articles**.

## Editing

Moderating is for editors and above, under **Content → Comments**.

### Comments a check holds back

Before a comment goes up, it's checked. One with too many links, or one its author already posted word for word in the past day, is **held**: its author sees it, marked as waiting for a moderator, and nobody else does. It also counts against them as a **violation**.

To review held comments, open **Content → Comments** and filter **Status** by **Held by a check**. **Why it was held** says which check stopped it.

- If it's fine, set **Status** to **Published** and save. It appears for everyone, and its violation is reversed.
- If it isn't, set it to **Hidden**, or leave it as it is.

### Hide or delete a comment

1. Open **Content → Comments** and find the comment.
2. To take it off the page, set **Status** to **Hidden** and save. This counts as a violation against its author. Replies to it stay, under a note that the comment was removed. Set it back to **Published** to restore it and reverse the violation.
3. To remove it for good, use **Delete**. Deleting a comment also deletes every reply under it.

Nobody can change what someone wrote: a comment is shown, held, hidden or deleted.

### When an account loses commenting

An account with too many recent violations can't comment until enough of them expire or are reversed. The comment box tells them when they can comment again. Admins set how many violations, and how long each one lasts, in **System → Settings → Comments**: three in 30 days to start.

To stop someone at once, open **Content → Comments**, go to the **Violations** tab, create one with their account as **Author** and **Block** as **Source**, and give a reason. A block lasts until someone ticks **Reversed** on it.

To lift a violation early, open it and tick **Reversed**.

## Admin

### Require a verified email address

Anyone signed in can comment. To limit comments to people whose email address is verified, an admin ticks **Require a verified email address to comment** in **System → Settings → Comments**. Google and Discord verify the addresses they share, and staff always count as verified. Anyone else, including members who signed up with Destiny.gg and haven't connected either, sees a note asking them to connect one of those from /account.

### Reply depth

Replies can nest five levels below a top-level comment. Admins change this in **System → Settings → Comments**. Lowering it never removes replies already posted; it only stops new ones past the limit, and the page says where replies stop.

### Where it's switched on

Comments are a beta feature. Admins switch them on in **System → Plugins** under **Comments**; staging and the live site each have their own switch. Readers sign in through **Single sign-on**, so that switch needs to be on too: with it off, comments stay off. While comments are off, articles show no comments, nobody can post, nobody can make a new account, and the Like button is hidden, but the comments already written are kept.
