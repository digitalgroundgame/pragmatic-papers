import type { Article, Media, MenuField, Topic, User, Volume } from "@/payload-types"
import { renamedTitle } from "@/utilities/siteName"
import { mediaVariant } from "@/utilities/mediaVariant"
import { getMediaUrl } from "@/utilities/getMediaUrl"
import { isResolved } from "@/utilities/relationships"
import { getSiteURL } from "@/utilities/getURL"
import { convertLexicalToPlaintext } from "@payloadcms/richtext-lexical/plaintext"
import type {
  BreadcrumbListLeaf,
  CollectionPageLeaf,
  NewsArticleLeaf,
  OrganizationLeaf,
  PeriodicalLeaf,
  PersonLeaf,
  PublicationVolumeLeaf,
  Thing,
  WebSiteLeaf,
} from "schema-dts"

const SERVER_URL = getSiteURL()
const SITE_DESCRIPTION =
  "Pragmatic, community-driven articles focusing on news, politics, economics, and more."

// Stable @id IRIs for core entities — used for cross-referencing across pages
const ORG_ID = `${SERVER_URL}/#organization`
const SITE_ID = `${SERVER_URL}/#website`
const PERIODICAL_ID = `${SERVER_URL}/#periodical`

export type JsonLdData = Thing

// Absolute, because a crawler resolves nothing against the page: with local
// storage, Payload's media URLs are paths like /api/media/file/x.jpg.
function getImageUrl(media: Media | number | null | undefined): string | undefined {
  if (!isResolved(media)) return undefined
  const url = getMediaUrl(mediaVariant(media, "og")?.url || media.url)
  return url ? new URL(url, SERVER_URL).href : undefined
}

export function buildArticleJsonLd(
  article: Article,
  path: string,
  siteName: string,
  volume?: Pick<Volume, "id" | "slug" | "title" | "volumeNumber" | "publishedAt"> | null,
): NewsArticleLeaf {
  const fullUrl = `${SERVER_URL}${path}`

  const authors = (article.authors || []).filter(isResolved<User>).map((author): PersonLeaf => ({
    "@type": "Person",
    "@id": `${SERVER_URL}/contributors/${author.slug}`,
    name: author.name || undefined,
    url: `${SERVER_URL}/contributors/${author.slug}`,
  }))

  const keywords = (article.topics || []).filter(isResolved<Topic>).map((t) => t.name)

  const image = getImageUrl(article.meta?.image || article.heroImage)

  return {
    "@type": "NewsArticle",
    "@id": `${fullUrl}#article`,
    headline: renamedTitle(article.meta?.title || article.title || "", siteName) || undefined,
    description: article.meta?.description || undefined,
    datePublished: article.publishedAt ?? article.createdAt,
    dateModified: article.contentUpdatedAt ?? undefined,
    inLanguage: "en-US",
    isAccessibleForFree: true,
    keywords: keywords.length > 0 ? keywords.join(", ") : undefined,
    author: authors.length > 0 ? authors : undefined,
    publisher: { "@type": "Organization", "@id": ORG_ID } satisfies OrganizationLeaf,
    isPartOf: volume?.id
      ? ({
          "@type": "PublicationVolume",
          "@id": volume.slug ? `${SERVER_URL}/volumes/${volume.slug}#volume` : undefined,
          name: volume.title ?? `Volume ${volume.volumeNumber}`,
          volumeNumber: volume.volumeNumber ?? undefined,
          isPartOf: { "@type": "Periodical", "@id": PERIODICAL_ID } satisfies PeriodicalLeaf,
        } satisfies PublicationVolumeLeaf)
      : undefined,
    image: image || undefined,
    mainEntityOfPage: { "@type": "WebPage", "@id": fullUrl },
  }
}

export function buildOrganizationJsonLd(siteName: string, sameAs?: string[]): OrganizationLeaf {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: siteName,
    url: SERVER_URL,
    logo: {
      "@type": "ImageObject",
      url: `${SERVER_URL}/the-pragmatic-papers-opengraph-image.png`,
    },
    description: SITE_DESCRIPTION,
    sameAs: sameAs && sameAs.length > 0 ? sameAs : undefined,
  }
}

export function buildWebSiteJsonLd(siteName: string): WebSiteLeaf {
  return {
    "@type": "WebSite",
    "@id": SITE_ID,
    name: siteName,
    url: SERVER_URL,
  }
}

export function buildPeriodicalJsonLd(siteName: string): PeriodicalLeaf {
  return {
    "@type": "Periodical",
    "@id": PERIODICAL_ID,
    name: siteName,
    description: SITE_DESCRIPTION,
    url: SERVER_URL,
    publisher: { "@type": "Organization", "@id": ORG_ID } satisfies OrganizationLeaf,
  }
}

export function buildPersonJsonLd(user: User, path: string): PersonLeaf {
  const fullUrl = `${SERVER_URL}${path}`
  const image = getImageUrl(user.profileImage)
  const sameAs = (user.socials || [])
    .map((s) => (s.link?.type === "custom" ? s.link.url : null))
    .filter((u): u is string => Boolean(u))

  return {
    "@type": "Person",
    "@id": fullUrl,
    name: user.name || undefined,
    url: fullUrl,
    description: user.biography
      ? convertLexicalToPlaintext({ data: user.biography }) || undefined
      : undefined,
    image: image || undefined,
    sameAs: sameAs.length > 0 ? sameAs : undefined,
    affiliation: user.affiliation ? { "@type": "Organization", name: user.affiliation } : undefined,
  }
}

export function buildBreadcrumbJsonLd(
  items?: { name: string; path: string }[],
): BreadcrumbListLeaf {
  const allItems = [
    { name: "Home", item: SERVER_URL },
    ...(items ?? []).map((item) => ({ name: item.name, item: `${SERVER_URL}${item.path}` })),
  ]
  return {
    "@type": "BreadcrumbList",
    itemListElement: allItems.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: entry.item,
    })),
  }
}

export function buildCollectionPageJsonLd(
  title: string,
  description: string,
  path: string,
): CollectionPageLeaf {
  return {
    "@type": "CollectionPage",
    name: title,
    description,
    url: `${SERVER_URL}${path}`,
  }
}

export function buildHomeJsonLd(siteName: string, socials?: MenuField): Thing[] {
  const sameAs = (socials || [])
    .map((s) => (s.link?.type === "custom" ? s.link.url : null))
    .filter((s): s is string => Boolean(s))
  return [
    buildWebSiteJsonLd(siteName),
    buildOrganizationJsonLd(siteName, sameAs.length > 0 ? sameAs : undefined),
    buildPeriodicalJsonLd(siteName),
    buildBreadcrumbJsonLd(),
  ]
}

export function buildVolumeJsonLd(volume: Volume, path: string): PublicationVolumeLeaf {
  const fullUrl = `${SERVER_URL}${path}`
  return {
    "@type": "PublicationVolume",
    "@id": `${fullUrl}#volume`,
    name: volume.title,
    description: volume.description || undefined,
    volumeNumber: volume.volumeNumber ?? undefined,
    datePublished: volume.publishedAt ?? undefined,
    url: fullUrl,
    isPartOf: { "@type": "Periodical", "@id": PERIODICAL_ID } satisfies PeriodicalLeaf,
  }
}
