import { type FieldHook } from "payload"

export const getNextVolumeNumber: FieldHook = async ({ req }) => {
  const { payload } = req
  const volumes = await payload.find({
    collection: "volumes",
    limit: 1,
    pagination: false,
    sort: "-volumeNumber",
    // A trashed volume keeps its number, and its slug, until it's deleted for good.
    trash: true,
    // Special editions have no number, and Postgres sorts nulls first when descending.
    where: { volumeNumber: { exists: true } },
  })
  const highestVolumeNumber = volumes?.docs?.[0]?.volumeNumber || 0
  return highestVolumeNumber + 1
}
