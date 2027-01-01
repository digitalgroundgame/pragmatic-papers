import type { CollectionBeforeDeleteHook } from "payload"

/** On Users: a card can't outlive its reader. */
export const deleteReadersCard: CollectionBeforeDeleteHook = async ({ id, req }) => {
  await req.payload.delete({
    collection: "reader-cards",
    where: { user: { equals: id } },
    overrideAccess: true,
    req,
  })
}
