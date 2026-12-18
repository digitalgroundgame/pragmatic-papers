---
title: Show store products on the site
navTitle: Merch
summary: Products sync from Shopify every six hours. Choose which appear in a page's Merch carousel, and feature, hide or badge them without touching Shopify.
publishedAt: 2026-08-16
revisedAt: 2026-12-27
heroImage: merch-hero.webp
heroAlt: A Merch block showing three products under Support the Papers
audience: [admin]
---

Products from the Shopify store copy themselves into the admin, and the **Merch** block shows them on a page.

## Reading

The Merch block is a carousel of products, each linking to the store, with a **Shop all** button. Sold-out products are marked _Sold Out_.

## Admin

### Where products come from

Products live under **Store → Merch** and copy themselves from Shopify every six hours. To pick up a change sooner, click **Sync Shopify** above the list. You can't create a product here, and prices, titles and stock are read-only: change those in Shopify. A product Shopify stops listing is archived and never shown.

Each product has a **Presentation** section that's ours and survives every sync:

- **Featured**: for blocks set to show featured products only.
- **Hidden**: keeps it out of every Merch block without touching Shopify.
- **Badge Override**: a short label such as _Last few_, up to 20 characters. Sold-out products get _Sold Out_ on their own.
- **Sort Order**: lower numbers come first.

### Adding the block

The block is available on pages, in the page layout or inside a Content block. Choose:

- **Layout**: _Full width (page)_ or _Square (sidebar)_.
- **Source**: _All synced products_, or _Filtered selection_ to narrow by Shopify collection (for example `apparel`), tag, featured products, or products you pick by hand. Hand-picked products appear in the order you arrange them.
- **Order By**: _Sort order_, _Title (A–Z)_ or _Newest first_.
- **Limit**: up to 24 products; 12 by default.
