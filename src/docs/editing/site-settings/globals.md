---
title: Change the header, footer and other site-wide settings
navTitle: Site-wide settings
summary: The menus, footer, ticker and system settings each have one page in the admin. Saving one changes every page on the site within a minute.
publishedAt: 2025-06-20
revisedAt: 2026-11-15
heroImage: globals-hero.webp
heroAlt: The site's menu, with its links and social icons
audience: [admin, editor]
---

Some things appear on every page rather than in one document: the header's menu, the footer, the ticker. Each has a single settings page in the admin's sidebar, under **Globals** or **System**. Saving one changes the whole site, usually within a minute.

## Header

Admins edit its **Navigation** tab; editors see it read-only. It holds:

- **Navigation Items**: the menu, up to 12 links.
- **Action Buttons**: up to 4 buttons in the top right. Give the most important one the **Branded** appearance.

Each link either points at a page, volume, article or topic on the site (**Internal link**), which keeps working if its address changes, or at any address (**Custom URL**). **Open in new tab** is for links that leave the site. Picking an internal link sets its **Label** to that document's title. Type over it afterwards to name the link yourself; picking another document replaces it again.

## Footer

Admins only. **Footer** holds:

- **Layout**: text blocks shown above the links.
- **Navigation Items**: up to 6 links.
- **Social Links**: up to 10 links to our accounts.
- **Copyright**: the line at the bottom. The © and the current year are added for you, so write only the name.

## Ticker

The ticker is the strip under the header that shows a live broadcast and our latest posts. It lives on the **Ticker** tab of **Header**: admins switch it on there, and editors hide a post with its **Hide** button, or by pasting its link from Bluesky, X or Substack under **Hidden posts**, then save. It's gone from the ticker straight away.

## System settings

Admins only, under **System**:

- **Site Settings** switches beta features on or off for this site. See [Switch beta features on per site in Site Settings](/docs/editing/site-settings/experiments).
- **Integrations** chooses whose accounts the ticker shows: up to 5 YouTube channels (when two are live at once, the first listed wins), Bluesky accounts, Substack publications and their post types, and X accounts. A table at the top shows which outside services are connected. Keys and passwords are never entered here; they're set where the site is hosted.
- **Plugins** lists the plugins the admin runs, ours and Payload's, whether each is on here, and links to the pages that hold their collections. Plugins that are still being tried out carry a **Beta** badge. Each plugin's switch is in its **Status** column: flip it and save, and it takes effect without a redeploy. A plugin that can't be switched off shows its switch greyed out, on. Plugins themselves are installed in code.
- **Article Recommendations** shows the articles ranked by readers' engagement. It updates itself; there's nothing to edit.

## Staging and the live site

Staging and the live site each keep their own copy of these settings. A change made on staging doesn't reach the live site, so make it in both if you want it in both.
