import type { CollectionSlug, Payload, PayloadRequest } from "payload"

import type { Media } from "@/payload-types"

import { isRecord } from "./isRecord"
import { docPath } from "./routes"

/** What a list needs to link to a document. */
export interface DocSummary {
  title: string
  href: string
  image: Media | null
}

/**
 * The published documents among `ids`, by ID, as a list links to them. For endpoints that keep
 * a reader's own IDs (reads, likes), whose documents may have been unpublished since.
 */
export async function publishedDocs(
  payload: Payload,
  collection: CollectionSlug,
  ids: (number | string)[],
  req?: Partial<PayloadRequest>,
): Promise<Map<string, DocSummary>> {
  if (ids.length === 0) return new Map()
  const { docs } = await payload.find({
    collection,
    where: { and: [{ id: { in: ids } }, { _status: { equals: "published" } }] },
    select: { title: true, slug: true, heroImage: true } as never,
    depth: 1,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return new Map(
    (docs as unknown as Record<string, unknown>[])
      .filter((doc) => typeof doc.slug === "string" && doc.slug)
      .map((doc) => [
        String(doc.id),
        {
          title: String(doc.title ?? ""),
          href: docPath(collection, String(doc.slug)),
          image: isRecord(doc.heroImage) ? (doc.heroImage as unknown as Media) : null,
        },
      ]),
  )
}
