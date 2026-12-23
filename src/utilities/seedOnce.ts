import type { Payload } from "payload"

/**
 * Content a deploy seeds (a starter page, a starter achievement) is the site's once it arrives:
 * editors change it or delete it. These record, in Payload's key-value store, that a document
 * was seeded on this site, so a deploy that finds it gone knows an editor deleted it and leaves
 * it deleted rather than seeding it again.
 */
const seededKey = (collection: string, slug: string): string => `seeded:${collection}:${slug}`

/** Whether a deploy has seeded `slug` into `collection` on this site before. */
export const wasSeeded = (payload: Payload, collection: string, slug: string): Promise<boolean> =>
  payload.kv.has(seededKey(collection, slug))

/** Records that `slug` was seeded into `collection`, or that the site already had it. */
export const markSeeded = (payload: Payload, collection: string, slug: string): Promise<void> =>
  payload.kv.set(seededKey(collection, slug), { at: new Date().toISOString() })

/**
 * Forgets every seeded document on this site, so the next `seedOnce` creates them again. Only
 * for the local seed, which deletes all content first: on a deployed site it would bring back
 * what editors deleted.
 */
export async function forgetSeeded(payload: Payload): Promise<void> {
  const keys = await payload.kv.keys()
  await Promise.all(
    keys.filter((key) => key.startsWith("seeded:")).map((key) => payload.kv.delete(key)),
  )
}

/** What `seedOnce` did: made the document, found the site already had it, or did nothing. */
export type SeedOutcome = "created" | "existing" | "seededBefore"

/**
 * Seeds one document once per site, the way every deploy-seeded document is: nothing if this
 * site was seeded with `key` before (an editor may have deleted it since), otherwise `create`
 * it unless `exists` finds the site already has one (`exists` may adopt that one, say by giving
 * it a key). Either way it's recorded, so later deploys leave it alone. A failure records
 * nothing, so the next deploy tries again.
 */
export async function seedOnce(
  payload: Payload,
  collection: string,
  key: string,
  { exists, create }: { exists: () => Promise<boolean>; create: () => Promise<unknown> },
): Promise<SeedOutcome> {
  if (await wasSeeded(payload, collection, key)) return "seededBefore"
  const outcome = (await exists()) ? "existing" : (await create(), "created")
  await markSeeded(payload, collection, key)
  return outcome
}
