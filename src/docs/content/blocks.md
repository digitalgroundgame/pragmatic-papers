---
title: Blocks in an article
navTitle: Blocks
summary: "Banners, code, photos, collages, embeds and timelines: the blocks you add to an article's text, and what readers see of each."
publishedAt: 2025-06-20
revisedAt: 2026-12-27
heroImage: blocks-hero.webp
heroAlt: A Media block showing a landscape image with its caption
audience: [writer, editor]
---

Blocks are the pieces you add to an article's text with the editor's **+** button or by typing `/` (see [the editor](/docs/getting-started/editor)). Each opens as a small form inside the text. Footnotes, math and the Interactive Map have docs of their own: [Footnotes](/docs/content/footnotes), [Math](/docs/content/math) and [Maps](/docs/interactives/maps).

## Banner

A **Banner** is a coloured box for an aside readers shouldn't miss: a correction, an update, a disclosure.

1. Insert **Banner** (type `/banner`).
2. Pick a **Style**: _Info_, _Warning_, _Error_ or _Success_. Each has its own colour.
3. Write the note. It can have bold, italic, underline and links.

Keep it to a sentence or two. For a correction, say what changed and when:

<banner style="warning">
**Correction, March 4:** An earlier version of this article gave the wrong date for the committee vote. It was held on March 2.
</banner>

## Code

The **Code** block shows code in a fixed-width box with syntax colouring and a **Copy** button, so it isn't reflowed like prose.

1. Insert **Code** (type `/code`).
2. Choose the **Language**: TypeScript, JavaScript or CSS.
3. Paste the code.

For a word or two of code inside a sentence, there's no need for a block. Readers see it like this:

```typescript
function wordCount(text: string): number {
  return text.trim().split(/\s+/).length
}
```

## Media

The **Media** block shows a single image or video. Insert **Media** (type `/media`) and choose a file, or upload a new one from the same window. Only images and videos are offered.

- **Photos** sit slightly wider than the text. Readers can click one to open it full size, with its caption.
- **Videos** play on their own, muted and looping, with no controls, like a moving picture. Use a Social Embed for a video readers should watch with sound.

A photo's **Alt** text and **Caption** belong to the file in Media, not to the block, so every place it's used shows the same ones. Write alt text for someone who can't see the photo: what's in it and why it matters here.

## Media Collage

When one picture isn't enough, the **Media Collage** block shows a set of them together.

1. Insert **Media Collage**.
2. Pick a **Layout**: _Grid_ or _Carousel_.
3. Under **Images**, add a row for each picture or video and choose it from Media. Drag rows to change the order.

**Grid** shows them two to a row (one per row on phones), with an odd one out centred on the last row and captions hidden. **Carousel** shows one at a time with previous and next arrows, swipeable on phones, looping back to the start, with each caption under its image. In both, readers can click an image to open it full size.

![A Media Collage block arranging several images](blocks-media-collage.webp)

## Social Embed

The **Social Embed** block shows a post, video or thread from another platform the way that platform displays it.

1. Insert **Social Embed** (type `/social`).
2. Paste the post's link into **URL**. A green tick means we can embed it; a red cross means the link isn't from a platform we support or isn't a post, and the article can't be published with it.

Supported: **X (Twitter)**, **YouTube**, **Reddit**, **Bluesky** and **TikTok**. Copy the link from the post itself (open it and copy the address bar), not from a profile or search page. Short share links, such as Reddit's `/s/` links or TikTok's `vm.tiktok.com`, only redirect to the post, so open them first. YouTube videos, Shorts and live streams all work, and a link with a start time plays from there. For X posts, **Hide Media** leaves out the post's photos or video, and **Hide Thread** shows just that post without the one it replied to.

When you save, we fetch the post and keep a copy with the article. While the post is live, readers get the platform's own version: the saved copy shows first, and the platform's card replaces it once it has loaded. If the card never loads, the copy stays. We check it again each time the article is saved: if an X, Reddit or Bluesky post has been deleted or made private by then, readers see our saved copy, and a deleted YouTube video shows a small notice with a link. If the platform doesn't answer, the copy we already had stays. If we never managed to fetch a post, readers may get that notice too, so check the preview and save again once the link works.

![A Social Embed block showing a quoted post](blocks-social-embed.webp)

Embeds load the platform's own script as the reader gets near them, which can be slow. One or two per article is plenty.

## Timeline

The **Timeline** block lays out dated events along a vertical line, alternating left and right. It works on pages too. Give it an optional title, then add one row per event:

- **Date** (required). Readers see it as, for example, _November 4, 2021_.
- **Title** and **Description**.
- **Avatar**: a picture from Media, shown as a small circle beside the event.
- **Enable citation**: tick it to add a source link.

Events appear in the order you enter them, not sorted by date. Drag rows to reorder them. A short one looks like this:

<timeline title="How a bill becomes law">
- 2025-01-09 **Introduced**: A member files the bill and it goes to committee.
- 2025-03-12 **Reported**: The committee votes to send it to the floor.
- 2025-04-02 **Passed the House**
- 2025-05-21 **Signed into law**
</timeline>

## Good to know

A picture used by a Media, Media Collage or Timeline block on a published article can't be deleted from Media until it's taken out (see **In use** in [Media](/docs/content/media)).
