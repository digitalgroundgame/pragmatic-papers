---
title: Sign in with Google, Discord or Destiny.gg
navTitle: Signing in
summary: Readers sign in with Google, Discord or Destiny.gg to comment. Staff can use Google or Discord on the admin's login page once they've linked them.
publishedAt: 2026-12-27
revisedAt: 2027-01-01
heroImage: sign-in-hero.webp
heroAlt: Sign in with Google and Sign in with Discord buttons above the email and password form
---

Nobody needs a password for the site: they sign in with an account they already have elsewhere.

## Reading

Readers sign in from the comment box under an article, from the [Join page](/join) or from [/account](/account), with **Google**, **Discord** or **Destiny.gg**. The first sign-in makes them an account with the **Member** role, which can comment and manage its own account, and nothing else. Members never see the admin.

At /account, a reader has a **card** with their name, their picture, what they've read and their achievements. Under it are two tabs. **Reading** has the next article in the volume they're partway through, their progress in each volume, and what they read and liked lately. **Settings** is where they change the name they comment under, choose their card's background, turn the newsletter on or off, connect another way to sign in, and delete their account. Destiny.gg doesn't share an email address, so an account made with it has none until its member connects Google or Discord, which adds the address that provider verified.

### Design your card

Where the card designer is switched on, a third tab, **Design**, lets you put your card together from its pieces: the paper, edge, corners, perforation and up to three marks. Click a part of the card to change it there, or pick its pieces under the tab. Clicking the card also changes what it says about you: the photo can be your picture or your initials in a color, each total can be swapped for another, such as your longest streak, and you choose which achievement pins are on the front. A stamped mark also comes in several inks. Pieces you've been given, or got with an achievement, are among the ones you can pick. The card shows each change as you make it, but nothing is kept until you click **Save card**. **Undo changes** goes back to the card you saved, and **Use a background instead** takes your design off.

## Writing

Staff sign in to the admin with their email and password (the [Join page](/join) links to that form too), and can add Google or Discord too: open your account (your avatar in the top right), go to the **Connections** tab and link them. After that, **Sign in with Google** or **Sign in with Discord** on the admin's login page signs you straight in. Email and password keep working, in case a provider is down.

Staff have a card at /account too, with their role on it, and the same tabs. If you have more than one role, **Settings** lets you pick which one the card shows, and so does clicking the role while you design your card. Until you do, it shows your most senior. The name there is also your byline. Your picture, biography and password are in the admin, and an admin deletes staff accounts.

## Editing

**Content → Cards** holds the pieces cards are made of: papers, trims, corners, perforations, marks (seals, stamps and stickers) and the pins for achievements. The achievement pins at /account use a pin as soon as it's saved. The special cards use a piece once it's out, with any **Who can use it** but **Not out yet**. Until then, the site shows its own copy of it.

**Who can use it** decides whether readers can put a piece on their own card with the card designer. Pins don't have it, since achievements give them out.

- **Not out yet**: only editors see it. Every new piece starts here, the published ones too, so set it to **Everyone** when it's ready. To put out several at once, tick them in the list, click **Edit** and pick **Who can use it**.
- **Everyone**: any reader can pick it.
- **Given as a reward** and **For sale**: only readers who have been given the piece can pick it. Its picture is public. Nothing is sold yet.

Moving a piece from **Everyone** to a reward takes it off the cards that have it, except for readers it was given to. **Not out yet** takes it off every card.

Most pieces are published from the place the card art is made, which puts its own pieces back as they were whenever it runs. It leaves the ones you add by hand alone. A piece's **Key** and **Kind** can't change once it's saved, so start a new piece instead. Only an admin can delete one, and not once a reader has it.

## Admin

The card designer is a beta feature. Admins switch it on in **System → Settings**, under **Experiments** ([Settings](/docs/system/settings)). While it's off, each card goes back to its background and the saved designs are kept.

Signing in is the **Single sign-on** plugin. Admins switch it on in **System → Plugins**; staging and the live site each have their own switch. Each provider also needs its keys, which are set where the site is hosted. Comments need it on, since readers sign in to comment ([Comments](/docs/community/comments)).

Achievements can give pieces: see [achievements](/docs/community/achievements). To give someone a piece yourself, open the person in **System → Users**, find **Card pieces** and click **Add new**. Choose the piece, and say what it's for if you like: only admins and chief editors see that, or who has which piece. To take one back, open it there, tick **Taken back** and give a reason. It comes off their card unless they also got it another way.

A few card designs are special: a reader can only pick one an admin has given them. To give one, open the person in **System → Users** and choose it under **Special cards**. It then appears among their backgrounds at /account. Only admins and chief editors see who has one.
