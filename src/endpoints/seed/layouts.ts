import type { PanelBlock } from "@/payload-types"
import type { RequiredDataFromCollectionSlug } from "payload"

import { articlesPage as starterArticlesPage } from "@/collections/Pages/starterPages/articles"
import { topicsPage as starterTopicsPage } from "@/collections/Pages/starterPages/topics"

import {
  createCTABlockNode,
  createHeadingNode,
  createLinkNode,
  createParagraph,
  createRichText,
  createRichTextFromParagraphs,
  createTextNode,
} from "./richtext"

type PageData = RequiredDataFromCollectionSlug<"pages">
type Panel = Pick<PanelBlock, "blockType" | "source" | "title">

export const SUPPORT_SLUG = "support"

/** Beside each topic's articles: retitled and reordered, so a page showing them shows the template. */
export const TOPIC_TEMPLATE: Panel[] = [
  { blockType: "panel", source: "contributors", title: "Who writes here" },
  { blockType: "panel", source: "relatedTopics" },
  { blockType: "panel", source: "mostRead", title: "Read this week" },
]

/** At the end of each article: retitled and reordered for the same reason. */
export const ARTICLE_TEMPLATE: Panel[] = [
  { blockType: "panel", source: "latestVolume", title: "In the latest volume" },
  { blockType: "panel", source: "topics", title: "More to explore" },
  { blockType: "panel", source: "mostRead" },
]

/** A topic with panels of its own instead of the Topics page's template. */
export const TOPIC_OWN_ASIDE: Panel[] = [
  { blockType: "panel", source: "mostRead", title: "Most read in politics this week" },
  { blockType: "panel", source: "latestVolume" },
]

/** /topics as an editor arranged it: the starter page with its template changed. */
export const localTopicsPage: PageData = {
  ...starterTopicsPage,
  template: { aside: TOPIC_TEMPLATE },
}

/** /articles as an editor arranged it: the starter page with its template changed. */
export const localArticlesPage: PageData = {
  ...starterArticlesPage,
  template: { aside: ARTICLE_TEMPLATE },
}

/**
 * A landing page: a high-impact hero with buttons, then a Content block, a Call to Action,
 * a Newsletter Signup and the store. The header's Donate button points here.
 */
export const supportPage = ({
  heroMediaId,
  merchProductIds,
}: {
  heroMediaId: number | null
  merchProductIds: number[]
}): PageData => ({
  title: "Support Pragmatic Papers",
  slug: SUPPORT_SLUG,
  hero: {
    type: "highImpact",
    richText: createRichText([
      createHeadingNode("Keep it free to read", "h1"),
      createParagraph(
        "Every article we publish stays free. Readers who chip in, subscribe and wear the merch are why.",
      ),
    ]),
    links: [
      {
        link: {
          type: "custom",
          label: "Donate",
          url: "https://example.com/donate",
          newTab: true,
          variant: "branded",
        },
      },
      { link: { type: "custom", label: "Read the latest", url: "/articles", variant: "outline" } },
    ],
    media: heroMediaId,
  },
  layout: [
    {
      blockType: "content",
      width: "narrow",
      columns: [
        {
          size: "full",
          richText: createRichTextFromParagraphs([
            "Pragmatic Papers is written by volunteers and edited by a small team. Hosting, research tools and the odd court filing fee are what the money goes to.",
            "We don't run ads beside the writing, and we never will put an article behind a paywall.",
          ]),
        },
      ],
    },
    {
      blockType: "cta",
      richText: createRichText([
        createHeadingNode("Write for us", "h3"),
        createParagraph([
          createTextNode("Pitches are open. Read a few "),
          createLinkNode("recent articles", "/articles"),
          createTextNode(" first, then send us a paragraph."),
        ]),
      ]),
      links: [
        { link: { type: "custom", label: "Send a pitch", url: "/contact", variant: "default" } },
      ],
    },
    {
      blockType: "newsletterSignup",
      heading: "Every volume in your inbox",
      description: "One email when a volume comes out, about once a month.",
      buttonLabel: "Subscribe",
    },
    {
      blockType: "content",
      columns: [
        {
          size: "full",
          richText: createRichText([
            createCTABlockNode({
              richText: createRichText([
                createParagraph("Can't give right now? Sharing an article helps just as much."),
              ]),
              links: [],
            }),
          ]),
        },
      ],
    },
    {
      blockType: "merch",
      heading: "Wear the papers",
      layout: "fullWidth",
      source: merchProductIds.length ? "filtered" : "all",
      selectedProducts: merchProductIds,
      limit: merchProductIds.length || 6,
    },
  ],
  meta: {
    title: "Support Pragmatic Papers",
    description: "Donate, subscribe or buy merch to keep Pragmatic Papers free to read.",
    image: null,
  },
})
