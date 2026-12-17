import type { CollectionAfterChangeHook, CollectionSlug, Plugin } from "payload"

import { readersChange } from "@/utilities/readersCopy"
import { docPath, type RoutedCollection } from "@/utilities/routes"

const REDIRECTS = "redirects" as const

/**
 * When readers' copy of a document moves to a new slug, redirects its old path to the
 * document. The redirect references the document rather than its path, so it follows later
 * renames and a chain never forms. The path a document lands on is cleared of redirects,
 * since pages check redirects before rendering and one there would hide the page (or loop,
 * when a slug goes back to an old one).
 */
export const redirectOldSlug: CollectionAfterChangeHook = async ({
  collection,
  doc,
  previousDoc,
  req,
}) => {
  // A draft save never moves readers' copy; skip the read `readersChange` makes for it.
  if (collection.versions?.drafts && (doc as { _status?: string })._status !== "published") {
    return doc
  }
  const change = await readersChange({ collection, doc, previousDoc, req })
  if (!change?.after?.slug || change.before?.slug === change.after.slug) return doc

  const slug = collection.slug
  const to = {
    type: "reference" as const,
    reference: { relationTo: slug as RoutedCollection, value: change.after.id as number },
    url: null,
  }
  const newPath = docPath(slug, change.after.slug)

  const { docs: removed } = await req.payload.delete({
    collection: REDIRECTS,
    where: { from: { equals: newPath } },
    depth: 0,
    overrideAccess: true,
    req,
  })
  for (const redirect of removed) {
    const target =
      redirect.to?.url ?? `${redirect.to?.reference?.relationTo} ${redirect.to?.reference?.value}`
    req.payload.logger.info(
      `Removed the redirect from ${newPath} (to ${target}): ${slug} ${change.after.id} now lives there`,
    )
  }

  const oldPath = change.before?.slug ? docPath(slug, change.before.slug) : null
  if (!oldPath || oldPath === "/") return doc

  // Hand-made redirects to the old path now go straight to the document.
  await req.payload.update({
    collection: REDIRECTS,
    where: { "to.type": { equals: "custom" }, "to.url": { equals: oldPath } },
    data: { to },
    overrideAccess: true,
    req,
  })

  const { docs } = await req.payload.find({
    collection: REDIRECTS,
    where: { from: { equals: oldPath } },
    limit: 1,
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  const existing = docs[0]
  if (existing) {
    await req.payload.update({
      collection: REDIRECTS,
      id: existing.id,
      data: { to },
      overrideAccess: true,
      req,
    })
  } else {
    await req.payload.create({
      collection: REDIRECTS,
      data: { from: oldPath, to },
      overrideAccess: true,
      req,
    })
  }
  req.payload.logger.info(`Redirecting ${oldPath} to ${newPath}`)

  return doc
}

/** Adds `redirectOldSlug` to each collection named, after its own afterChange hooks. */
export const slugRedirects =
  (collections: readonly CollectionSlug[]): Plugin =>
  (config) => ({
    ...config,
    collections: config.collections?.map((collection) =>
      collections.includes(collection.slug as CollectionSlug)
        ? {
            ...collection,
            hooks: {
              ...collection.hooks,
              afterChange: [...(collection.hooks?.afterChange ?? []), redirectOldSlug],
            },
          }
        : collection,
    ),
  })
