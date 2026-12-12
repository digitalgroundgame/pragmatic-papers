import type { RequiredDataFromCollectionSlug } from "payload"

import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"
import { createHeadingNode, createParagraph, createRichText } from "@/utilities/lexical"
import { SITE_NAME } from "@/utilities/siteName"

const TITLE = "Articles"
const DESCRIPTION = "Browse all articles published by Pragmatic Papers."

/**
 * /articles, a site page: its Template tab holds the panels at the end of every article. A
 * deploy creates it as a draft, so editors can arrange those panels and the page before
 * publishing it; until it's published, articles end with the same defaults it starts with.
 */
export const articlesPage: RequiredDataFromCollectionSlug<"pages"> = {
  title: TITLE,
  slug: "articles",
  // The route's path: never regenerated from the title.
  generateSlug: false,
  key: "articles",
  hero: {
    type: "pageHero",
    richText: createRichText([createHeadingNode(TITLE, "h1"), createParagraph(DESCRIPTION)]),
    links: [],
    media: null,
  },
  layout: [
    {
      blockType: "volumeView",
      introContent: null,
      populateBy: "collection",
      relationTo: "volumes",
      limit: 6,
      selectedDocs: [],
    },
  ],
  // The panels at the end of every article.
  template: { aside: [...DEFAULT_ASIDES.article] },
  meta: { title: `${TITLE} | ${SITE_NAME}`, description: DESCRIPTION, image: null },
}
