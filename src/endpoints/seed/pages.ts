import type { Page } from "@/payload-types"
import type { Payload, RequiredDataFromCollectionSlug } from "payload"

import { seedPage } from "@/collections/Pages/starterPages"

import { createContactForm } from "./forms"
import { localArticlesPage, localTopicsPage, supportPage as supportPageData } from "./layouts"
import { devMerchCatalogue, seedMerchProducts } from "./merch"
import {
  createHeadingNode,
  createLinkNode,
  createListItemNode,
  createListNode,
  createMerchBlockNode,
  createParagraph,
  createRichText,
  createRichTextFromString,
  createRichTextFromParagraphs,
  createTextNode,
} from "./richtext"

type PageData = RequiredDataFromCollectionSlug<"pages">

/**
 * Creates a page for the local seed, published, through the same `seedPage` a deploy's starter
 * pages go through. The seed has just emptied the database, so a page still at the slug (a
 * leftover of a failed cleanup) is replaced.
 */
export const seedLocalPage = (
  payload: Payload,
  data: PageData,
  context?: Record<string, unknown>,
): Promise<Page> => seedPage(payload, data, { status: "published", existing: "replace", context })

/** The local seed's /feeds, written as an editor would: a Content block linking each feed. */
const localFeedsPage: PageData = {
  title: "Feeds",
  slug: "feeds",
  hero: {
    type: "pageHero",
    richText: createRichText([
      createHeadingNode("Feeds", "h1"),
      createParagraph("Follow Pragmatic Papers in a feed reader."),
    ]),
    links: [],
    media: null,
  },
  layout: [
    {
      blockType: "content",
      columns: [
        {
          size: "full",
          richText: createRichText([
            createParagraph(
              "Paste a feed's address into your feed reader to get new pieces as they're published.",
            ),
            createListNode([
              createListItemNode([createLinkNode("Articles", "/articles/feed.xml")], 1),
              createListItemNode([createLinkNode("Volumes", "/volumes/feed.xml")], 2),
            ]),
            createParagraph([
              createTextNode("Search engines can start from the "),
              createLinkNode("sitemap index", "/sitemap_index.xml"),
              createTextNode("."),
            ]),
          ]),
        },
      ],
    },
  ],
  meta: { title: "Feeds", description: "Follow Pragmatic Papers in a feed reader.", image: null },
}

interface PageConfig {
  title: string
  slug: string
  content: string
  description: string
}

interface CreatePagesResult {
  aboutPage: Page
  articlesPage: Page
  contactPage: Page
  feedsPage: Page
  privacyPolicyPage: Page
  supportPage: Page
  termsOfUsePage: Page
  topicsPage: Page
  volumesPage: Page
}

interface AboutContributors {
  chiefEditorIds: number[]
  editorIds: number[]
  writerIds: number[]
}

/** Hero richText with a heading containing the page name (for pageHero type). */
const createHeroRichTextHeading = (pageTitle: string, tag: "h1" | "h2" | "h3" | "h4" = "h1") => ({
  root: {
    children: [
      {
        children: [
          {
            detail: 0,
            format: 0,
            mode: "normal",
            style: "",
            text: pageTitle,
            type: "text",
            version: 1,
          },
        ],
        direction: "ltr" as const,
        format: "" as const,
        indent: 0,
        tag,
        type: "heading" as const,
        version: 1,
      },
    ],
    direction: "ltr" as const,
    format: "" as const,
    indent: 0,
    type: "root",
    version: 1,
  },
})

export const createPages = async (
  payload: Payload,
  contributors?: AboutContributors,
  mediaIds?: number[],
  context?: Record<string, unknown>,
): Promise<CreatePagesResult> => {
  const pageConfigs: Record<
    "about" | "contact" | "privacyPolicy" | "termsOfUse" | "volumes",
    PageConfig
  > = {
    about: {
      title: "About",
      slug: "about",
      content:
        "Welcome to Pragmatic Papers. We are dedicated to publishing high-quality research and scholarly articles across various disciplines.",
      description: "Learn more about Pragmatic Papers and our mission.",
    },
    contact: {
      title: "Contact",
      slug: "contact",
      content:
        "We would love to hear from you. Please reach out to us if you have any questions, suggestions, or inquiries.",
      description: "Get in touch with the Pragmatic Papers team.",
    },
    privacyPolicy: {
      title: "Privacy Policy",
      slug: "privacy-policy",
      content:
        "Your privacy is important to us. This privacy policy explains how we collect, use, and protect your personal information when you use our website.",
      description: "Read our privacy policy to understand how we handle your data.",
    },
    termsOfUse: {
      title: "Terms of Use",
      slug: "terms-of-use",
      content:
        "By using our website, you agree to these terms of use. Please read them carefully before accessing or using our services.",
      description: "Review our terms of use before using our website.",
    },
    volumes: {
      title: "Volumes",
      slug: "volumes",
      content:
        "Explore our published volumes. Each volume is a themed collection of articles, edited and introduced by our editorial team.",
      description: "Explore all volumes published by Pragmatic Papers.",
    },
  }

  const { about, contact, privacyPolicy, termsOfUse, volumes } = pageConfigs

  const aboutBody = [
    about.content,
    "Pragmatic Papers is reader-supported. Everything we publish stays free to read — merchandise is one of the ways we cover the bills.",
  ]

  const aboutLayout: PageData["layout"] = []

  if (mediaIds?.length) {
    // Products live in their own collection now — the block stores a query, so
    // the rows have to exist before the page referencing them does. Upserted
    // from the shared dev catalogue, which the home page seeds in full.
    const merchProductIds = await seedMerchProducts(
      payload,
      devMerchCatalogue(mediaIds).slice(0, 3),
      context,
    )

    aboutLayout.push({
      blockType: "content",
      columns: [
        {
          size: "twoThirds",
          richText: createRichTextFromParagraphs(aboutBody),
        },
        {
          size: "oneThird",
          richText: createRichText([
            createMerchBlockNode({
              heading: "Support Our Work",
              layout: "square",
              // Hand-picked, so the sidebar shows these three in this order
              // however the catalogue grows.
              source: "filtered",
              selectedProducts: merchProductIds,
              limit: merchProductIds.length,
            }),
          ]),
        },
      ],
    })
  } else {
    aboutLayout.push({
      blockType: "content",
      columns: [
        {
          size: "full",
          richText: createRichTextFromParagraphs(aboutBody),
        },
      ],
    })
  }

  if (contributors?.chiefEditorIds.length) {
    aboutLayout.push({
      blockType: "contributors",
      title: "Chief Editors",
      people: contributors.chiefEditorIds,
    })
  }
  if (contributors?.editorIds.length) {
    aboutLayout.push({
      blockType: "contributors",
      title: "Editors",
      people: contributors.editorIds,
    })
  }
  if (contributors?.writerIds.length) {
    aboutLayout.push({
      blockType: "contributors",
      title: "Authors",
      people: contributors.writerIds,
    })
  }

  const aboutPage = await seedLocalPage(
    payload,
    {
      title: about.title,
      slug: about.slug,
      hero: {
        type: "lowImpact",
        richText: null,
        links: [],
        media: null,
      },
      layout: aboutLayout,
      meta: {
        title: about.title,
        description: about.description,
        image: null,
      },
    },
    context,
  )

  // Deployed sites get it as a draft on deploy (createMissingStarterPages), with the code's
  // default panels; this one's template is changed, as an editor would.
  const articlesPage = await seedLocalPage(payload, localArticlesPage, context)

  const contactForm = await createContactForm(payload)

  const contactPage = await seedLocalPage(
    payload,
    {
      title: contact.title,
      slug: contact.slug,
      hero: {
        type: "lowImpact",
        richText: null,
        links: [],
        media: null,
      },
      layout: [
        {
          blockType: "content",
          columns: [
            {
              size: "full",
              richText: createRichTextFromString(contact.content),
            },
          ],
        },
        {
          blockType: "formBlock",
          form: contactForm.id,
          enableIntro: false,
        },
      ],
      meta: {
        title: contact.title,
        description: contact.description,
        image: null,
      },
    },
    context,
  )

  const privacyPolicyPage = await seedLocalPage(
    payload,
    {
      title: privacyPolicy.title,
      slug: privacyPolicy.slug,
      hero: {
        type: "lowImpact",
        richText: null,
        links: [],
        media: null,
      },
      layout: [
        {
          blockType: "content",
          columns: [
            {
              size: "full",
              richText: createRichTextFromString(privacyPolicy.content),
            },
          ],
        },
      ],
      meta: {
        title: privacyPolicy.title,
        description: privacyPolicy.description,
        image: null,
      },
    },
    context,
  )

  const termsOfUsePage = await seedLocalPage(
    payload,
    {
      title: termsOfUse.title,
      slug: termsOfUse.slug,
      hero: {
        type: "lowImpact",
        richText: null,
        links: [],
        media: null,
      },
      layout: [
        {
          blockType: "content",
          columns: [
            {
              size: "full",
              richText: createRichTextFromString(termsOfUse.content),
            },
          ],
        },
      ],
      meta: {
        title: termsOfUse.title,
        description: termsOfUse.description,
        image: null,
      },
    },
    context,
  )

  const volumesPage = await seedLocalPage(
    payload,
    {
      title: volumes.title,
      slug: volumes.slug,
      hero: {
        type: "pageHero",
        richText: createHeroRichTextHeading(volumes.title),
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
      meta: {
        title: volumes.title,
        description: volumes.description,
        image: null,
      },
    },
    context,
  )

  // The footer links here. A deployed site's /feeds is its editors' own page.
  const feedsPage = await seedLocalPage(payload, localFeedsPage, context)

  // Deployed sites get this page as a draft on deploy (createMissingStarterPages); a local
  // database gets it published, its template changed.
  const topicsPage = await seedLocalPage(payload, localTopicsPage, context)

  const supportPage = await seedLocalPage(
    payload,
    supportPageData({
      heroMediaId: mediaIds?.[1] ?? null,
      merchProductIds: mediaIds?.length
        ? await seedMerchProducts(payload, devMerchCatalogue(mediaIds), context)
        : [],
    }),
    context,
  )

  return {
    aboutPage,
    articlesPage,
    contactPage,
    feedsPage,
    privacyPolicyPage,
    supportPage,
    topicsPage,
    termsOfUsePage,
    volumesPage,
  }
}
