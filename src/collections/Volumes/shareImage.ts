import type { Volume } from "@/payload-types"

/** The volume with its cover standing in for the share image when the SEO tab sets none. */
export function withCoverAsShareImage<T extends Pick<Volume, "cover" | "meta">>(volume: T): T {
  if (volume.meta?.image || !volume.cover) return volume
  return { ...volume, meta: { ...volume.meta, image: volume.cover } }
}
