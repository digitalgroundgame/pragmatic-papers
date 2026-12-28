---
title: Switch plugins on and off
navTitle: Plugins
summary: System → Plugins lists the plugins the admin is built from, ours and Payload's, with a switch for each one that can be turned off.
publishedAt: 2026-12-27
heroImage: plugins-hero.webp
heroAlt: The Plugins page listing Guided tours and SSO, each with a Beta badge and its switch on
heroFocus: 0 50
audience: [admin]
---

Much of the admin is built from **plugins**: help docs, comments, sign-in, invites and more are each one, alongside plugins from Payload, the CMS the admin runs on, like search, redirects and the form builder.

## Admin

**System → Plugins** lists every plugin, whether it's on here, and links to the pages that hold its collections.

- **Switches.** A plugin that can be turned off has a switch in its **Status** column. Flip it and save, and it takes effect without a redeploy. A plugin that can't be switched off shows its switch greyed out, on.
- **Beta.** A plugin still being tried out carries a **Beta** badge, and starts switched off. Readers see a flask beside what it adds to the site, with a note that it may change. The Like buttons have none: they have no heading to carry one.
- **Off.** Switching a plugin off stops what it does, but keeps everything it stored, so switching it back on brings it all back.

Plugins with switches today: **Help docs**, **Notifications** (the bell), **Guided tours**, **Single sign-on**, **Comments**, **Achievements**, **Likes** and **Invites**. Comments need Single sign-on on too, since readers sign in to comment, and Likes need both.

Each site has its own switches: turning one on in staging doesn't touch the live site. Plugins themselves are installed in code, so adding or removing one takes a release.
