---
title: Media
summary: Upload photos, video and audio, search Unsplash without leaving the admin, and see what's using a file before you delete it.
publishedAt: 2026-09-28
revisedAt: 2026-12-27
heroImage: media-hero.webp
heroAlt: The Unsplash search in Media uploads with a grid of photos
---

**Content → Media** holds every photo, video and recording the site shows. A file's **Alt** text and **Caption** belong to it, so every article, page or block that uses it shows the same ones.

## Writing

### Find a photo on Unsplash

When an article needs a photo and you don't have one, search [Unsplash](https://unsplash.com) from the admin and use what you find, credit and all.

Wherever you upload to Media there's a **Search Unsplash** button next to **Select a file** and **Paste URL**. That includes the **Create New** drawer you get from an article's image fields, so you don't have to leave the article you're writing.

1. Click **Search Unsplash** and type what you're looking for.
2. Narrow it to landscape, portrait or square photos if the slot needs a particular shape.
3. Click a photo. It becomes the upload, just as if you'd picked a file from your computer.

![The Search Unsplash drawer: a search box, orientation filters and a grid of photos](media-unsplash-drawer.webp)

The photographer's credit goes into the caption straight away, linked to their Unsplash profile as Unsplash asks. Fill in the alt text as you would for any image, then save.

- **Leave the credit in.** The first save writes it again from Unsplash, so editing it before then changes nothing. Swapping the file for one of your own takes it out.
- **Searches are rationed.** Unsplash allows us a limited number of requests an hour, and each search, pick and save uses one or two. The search drawer shows how many are left; if they run out, try again later.
- **Saving needs Unsplash.** If Unsplash can't be reached when you save, the save fails rather than keeping a photo without its credit. Wait a moment and save again.

### Audio

Narrators and every other staff role can upload recordings. See [Narration](/docs/content/narration).

## In use

Deleting an image that a published article still shows would leave a hole on the live site. So a file that published content uses can't be deleted until nothing published uses it any more.

![The Media References tab listing the documents that use an image](media-references.webp)

### Where it's used

Open the file and switch to the **References** tab, next to **Content**. It lists every published document that uses it, with the field it's in: for example an article's hero image, its narration audio, its SEO image, or a block in its content. Click a title to open that document in a new tab. If nothing published uses it, the tab says so and you can delete it as usual.

- **Only published versions count.** A draft that points at the file doesn't stop you deleting it, so check your own drafts before you do.
- Articles, pages, volumes, topics, interactives, help docs and user profile pictures are all checked.
- Inside content, a **Media** block, an image in a **Media Collage** and a **Timeline** event's picture count. A plain link to the file doesn't.

If you try to delete a file that's in use, the admin refuses and names up to three of the documents using it, for example: _Can't delete: it's used in "The Article" (article hero image). Replace or remove it there first._ This applies to bulk deletes from the Media list too.

### Detaching

You can replace or remove the file in each document yourself, or let the References tab do it:

1. Click **Detach** beside a document.
2. Confirm with **Detach and publish**.

Detaching takes the file out of that field and publishes the document straight away. A Media block showing it is removed, a collage loses that one image (and goes entirely if it was the last one), and a timeline event loses its picture.

If detaching doesn't work:

- **The document has unpublished changes.** Detaching would publish them too, so publish or discard them first.
- **You don't have permission.** Detaching publishes, so it needs someone who can publish that document. Writers can ask an editor.
- **Saving put the file back.** Some fields fill themselves in from another one (an article's SEO image comes from its hero image). Detach the other field first.

## Editing

Deleting moves a file to the trash, so a file in use can't go to the trash either. Editors and above can trash any media; everyone else can trash only what they uploaded. Only admins and chief editors can delete it for good. See [The trash](/docs/content/trash).
