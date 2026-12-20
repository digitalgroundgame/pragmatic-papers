import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle } from "../articles"
import { createMediaCollageBlock } from "../features/media-collage"
import { createMediaFromURL } from "../media"
import {
  createLinkNode,
  createMediaBlockNode,
  createParagraph,
  createRichText,
  createRichTextFromString,
  createTextNode,
} from "../richtext"

export const PICTURE_ESSAY_SLUG = "a-week-on-the-campaign-trail-in-pictures"

/**
 * A photo essay: single pictures and collages (grid and carousel), each opening in the
 * lightbox. The pictures cover the lightbox's edge cases: a wide panorama, a tall portrait,
 * a caption long enough to scroll, one with a link and one with no caption.
 */
// Deliberately long caption to verify that the caption scrolls independently
// without affecting the image area (tests overflow-y-auto on captionClassName).
const LONG_CAPTION =
  "This is a deliberately long caption to test the scrollable caption area in the lightbox. " +
  "When a caption exceeds approximately four lines of text it should begin scrolling within its own " +
  "container, leaving the image completely undisturbed above it. " +
  "You are reading line three now — the scroll threshold should be approaching. " +
  "Here is the fifth line, which should be hidden behind the scroll boundary and only visible " +
  "after scrolling down within the caption area itself."

export const createPictureEssayExample = async (
  payload: Payload,
  writer: User,
  mediaDocs: Media[],
  topics: number[] = [],
  context?: Record<string, unknown>,
): Promise<number> => {
  // Create media with captions
  const [itsBadMedia, blueCoatMedia, wideMedia, portraitMedia, longCaptionMedia] =
    await Promise.all([
      createMediaFromURL(
        payload,
        "https://wikicdn.destiny.gg/f/fd/ITSBAD.png",
        "It's bad, what do you want me to say!",
        {
          caption: createRichText([
            createParagraph([
              createTextNode("It's bad, what do you want me to say! "),
              createLinkNode("Learn more", "https://destiny.gg", true),
            ]),
          ]),
        },
        { placeholder: true },
      ),
      createMediaFromURL(
        payload,
        "https://wikicdn.destiny.gg/6/64/BlueCoat.jpg",
        "A snazzy blue jacket",
        {
          caption: createRichTextFromString("A snazzy blue jacket"),
        },
        { placeholder: true },
      ),
      // Wide landscape (≈5:1) — tests max-w-[90vw] constraint (horizontal overflow fix)
      createMediaFromURL(
        payload,
        "https://picsum.photos/seed/pp-wide/1920/400.jpg",
        "A wide panoramic landscape",
        {
          caption: createRichTextFromString(
            "Wide landscape: should never overflow the viewport horizontally.",
          ),
        },
        { placeholder: true },
      ),
      // Tall portrait (≈4:9) — tests max-h-[80dvh] constraint (vertical overflow fix)
      createMediaFromURL(
        payload,
        "https://picsum.photos/seed/pp-portrait/400/900.jpg",
        "A tall portrait image",
        {
          caption: createRichTextFromString(
            "Tall portrait: should fit within the viewport height.",
          ),
        },
        { placeholder: true },
      ),
      // Long caption — tests overflow-y-auto scrolling on the caption area
      createMediaFromURL(
        payload,
        "https://picsum.photos/seed/pp-caption/800/600.jpg",
        "An image with a very long caption",
        {
          caption: createRichTextFromString(LONG_CAPTION),
        },
        { placeholder: true },
      ),
    ])

  // Build the article content programmatically
  const content = createRichText([
    // Short caption baseline
    createParagraph("Monday began with a sign nobody had proofread."),
    createMediaBlockNode(itsBadMedia.id),
    // Wide landscape — horizontal overflow regression test
    createParagraph("The county fairground from the stands, an hour before the gates opened."),
    createMediaBlockNode(wideMedia.id),
    // Tall portrait — vertical overflow regression test
    createParagraph("The stage crew's ladder, the tallest thing on the field."),
    createMediaBlockNode(portraitMedia.id),
    // Long caption — caption scroll test
    createParagraph("A volunteer explained the whole route to us, and we wrote it all down."),
    createMediaBlockNode(longCaptionMedia.id),
    // No caption — baseline (mediaDocs have no caption set)
    ...(mediaDocs[0]
      ? [
          createParagraph("Some pictures need no explaining."),
          createMediaBlockNode(mediaDocs[0].id),
        ]
      : []),
    // Grid with mixed aspect ratios
    createParagraph("Tuesday and Wednesday, in four stops."),
    createMediaCollageBlock(
      [mediaDocs[3]?.id, mediaDocs[0]?.id, mediaDocs[2]?.id, mediaDocs[1]?.id].filter(
        (id): id is number => id !== undefined,
      ),
      "grid",
    ),
    createParagraph("The diner circuit, one booth at a time."),
    createMediaCollageBlock(
      [mediaDocs[3]?.id, mediaDocs[0]?.id, mediaDocs[2]?.id].filter(
        (id): id is number => id !== undefined,
      ),
      "carousel",
    ),
    createParagraph("Thursday, from the press van."),
    createMediaCollageBlock(
      [wideMedia.id, portraitMedia.id, blueCoatMedia.id, itsBadMedia.id].filter(
        (id): id is number => id !== undefined,
      ),
      "carousel",
    ),
    createParagraph("What was left on Friday."),
    createMediaCollageBlock(
      [mediaDocs[0]?.id, itsBadMedia.id, blueCoatMedia.id].filter(
        (id): id is number => id !== undefined,
      ),
      "grid",
    ),
  ])

  // Create the article
  const title = "A Week on the Campaign Trail, in Pictures"
  const article = await createArticle(
    payload,
    {
      title,
      content,
      authors: [writer.id],
      topics: topics,
      slug: PICTURE_ESSAY_SLUG,
      heroImage: mediaDocs[0]?.id,
      meta: {
        title,
        description:
          "Rallies, diners and a long drive between them: a photo essay in grids and carousels, every picture opening full size with its caption.",
        image: mediaDocs[0]?.id,
      },
    },
    context,
  )

  return article.id
}
