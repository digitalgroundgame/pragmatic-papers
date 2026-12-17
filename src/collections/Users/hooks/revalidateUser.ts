import type { User } from "@/payload-types"
import type { CollectionAfterChangeHook } from "payload"

import { isStaff } from "@/access/roles"
import { revalidateForReaders } from "@/hooks/revalidateForReaders"

/** Whether anything public shows this user: staff, or anyone with a public author page. */
export const isOnPublicPages = (user: User | null | undefined): boolean =>
  Boolean(user && (isStaff(user) || user.publicProfile))

export const revalidateUser: CollectionAfterChangeHook<User> = async ({
  doc,
  previousDoc,
  req: { payload, context },
}) => {
  if (context.disableRevalidate) return doc
  // A member (a commenter) has no page and is credited on none, before or after.
  if (!isOnPublicPages(doc) && !isOnPublicPages(previousDoc)) return doc

  // Every path to revalidate here and purge on the Worker.
  const paths: string[] = []

  const slugsToRevalidate = new Set<string | null | undefined>()
  slugsToRevalidate.add(doc.slug)
  if (previousDoc?.slug && previousDoc.slug !== doc.slug) {
    slugsToRevalidate.add(previousDoc.slug)
  }

  for (const slug of slugsToRevalidate) {
    if (slug) paths.push(`/contributors/${slug}`)
  }
  paths.push("/contributors")

  // Find all published articles where this user is an author and revalidate them
  const articles = await payload.find({
    collection: "articles",
    where: {
      authors: {
        equals: doc.id,
      },
      _status: {
        equals: "published",
      },
    },
    select: {
      slug: true,
    },
    depth: 0,
    limit: 0,
    pagination: false,
  })

  for (const article of articles.docs) paths.push(`/articles/${article.slug}`)

  // Volumes holding those articles, and the volumes this user created (they hold its byline).
  const articleIds = articles.docs.map((a) => a.id)
  const volumes = await payload.find({
    collection: "volumes",
    where: {
      or: [
        { createdBy: { equals: doc.id } },
        ...(articleIds.length ? [{ "articles.id": { in: articleIds } }] : []),
      ],
    },
    select: {
      slug: true,
    },
    depth: 0,
    limit: 0,
    pagination: false,
  })

  for (const volume of volumes.docs) paths.push(`/volumes/${volume.slug}`)

  // Bylines show on the listings too; `shared` covers them on the Worker.
  revalidateForReaders(payload.logger, `author ${doc.slug ?? doc.id}`, { paths, shared: true })

  return doc
}
