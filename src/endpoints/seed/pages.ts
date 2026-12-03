import type { Page } from "@/payload-types"
import type { Payload, RequiredDataFromCollectionSlug } from "payload"

import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"
import { feedsPage as starterFeedsPage } from "@/collections/Pages/starterPages/feeds"
import { topicsPage as starterTopicsPage } from "@/collections/Pages/starterPages/topics"

import { createContactForm } from "./forms"
import { devMerchCatalogue, seedMerchProducts } from "./merch"
import {
  createMerchBlockNode,
  createRichText,
  createRichTextFromString,
  createRichTextFromParagraphs,
} from "./richtext"

type PageData = RequiredDataFromCollectionSlug<"pages">

/**
 * Creates a page, or updates the existing one if a slug conflict is detected.
 * Needed because Payload's internal version cleanup can fail during bulk deletes,
 * leaving orphaned records that cause unique slug violations on re-seed.
 */
export async function createOrUpdatePage(
  payload: Payload,
  data: PageData,
  context?: Record<string, unknown>,
): Promise<Page> {
  try {
    return await payload.create({ collection: "pages", context, data })
  } catch (err) {
    const isSlugConflict = err instanceof Error && err.message.toLowerCase().includes("slug")
    if (!isSlugConflict) throw err

    const existing = await payload.find({
      collection: "pages",
      where: { slug: { equals: data.slug } },
      limit: 1,
    })

    const existingPage = existing.docs[0]
    if (!existingPage) throw err

    payload.logger.warn(
      `Page slug "${data.slug}" already exists (id: ${existingPage.id}), updating instead of creating.`,
    )

    return await payload.update({
      collection: "pages",
      id: existingPage.id,
      context,
      data,
    })
  }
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
    "about" | "articles" | "contact" | "privacyPolicy" | "termsOfUse" | "volumes",
    PageConfig
  > = {
    about: {
      title: "About",
      slug: "about",
      content:
        "Welcome to Pragmatic Papers. We are dedicated to publishing high-quality research and scholarly articles across various disciplines.",
      description: "Learn more about Pragmatic Papers and our mission.",
    },
    articles: {
      title: "Articles",
      slug: "articles",
      content:
        "Browse our collection of peer-reviewed articles and research papers. Each volume brings together curated works from leading scholars.",
      description: "Browse all articles published by Pragmatic Papers.",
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

  const { about, articles, contact, privacyPolicy, termsOfUse, volumes } = pageConfigs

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

  const aboutPage = await createOrUpdatePage(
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
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  const articlesPage = await createOrUpdatePage(
    payload,
    {
      title: articles.title,
      slug: articles.slug,
      // The Articles site page: its Template tab holds the aside at the end of each article.
      key: "articles",
      generateSlug: false,
      hero: {
        type: "pageHero",
        richText: createHeroRichTextHeading(articles.title),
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
      // The panels at the end of every article: the ones a site without this page shows.
      template: { aside: [...DEFAULT_ASIDES.article] },
      meta: {
        title: articles.title,
        description: articles.description,
        image: null,
      },
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  const contactForm = await createContactForm(payload)

  const contactPage = await createOrUpdatePage(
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
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  const privacyPolicyPage = await createOrUpdatePage(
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
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  const termsOfUsePage = await createOrUpdatePage(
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
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  const volumesPage = await createOrUpdatePage(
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
      _status: "published",
      publishedAt: new Date().toISOString(),
    },
    context,
  )

  // Deployed sites get these pages as drafts on deploy (createMissingStarterPages); a local
  // database gets them published.
  const feedsPage = await createOrUpdatePage(
    payload,
    { ...starterFeedsPage, _status: "published", publishedAt: new Date().toISOString() },
    context,
  )
  const topicsPage = await createOrUpdatePage(
    payload,
    { ...starterTopicsPage, _status: "published", publishedAt: new Date().toISOString() },
    context,
  )

  return {
    aboutPage,
    articlesPage,
    contactPage,
    feedsPage,
    privacyPolicyPage,
    topicsPage,
    termsOfUsePage,
    volumesPage,
  }
}
