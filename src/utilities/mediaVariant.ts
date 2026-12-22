import type { Media } from "@/payload-types"

/** A resized copy Payload stores at upload (`imageSizes` on the Media collection). */
export type MediaVariant = keyof NonNullable<Media["sizes"]>

interface VariantFile {
  url?: string | null
  width?: number | null
  height?: number | null
}
interface WithVariants {
  sizes?: { [Name in MediaVariant]?: VariantFile | null } | null
}

/**
 * One of the upload's stored variants, the only place that reads Payload's `sizes`
 * (Payload 4 renames them `variants`). Page images don't use them: next/image resizes the
 * original (`CMSImage`). Variants are for fixed files: link previews, avatars, emails.
 */
export function mediaVariant(
  media: WithVariants | null | undefined,
  name: MediaVariant,
): VariantFile | undefined {
  return media?.sizes?.[name] ?? undefined
}

/** The `select` that loads only the named variants of an upload. */
export function selectVariants<Name extends MediaVariant>(
  ...names: Name[]
): { sizes: Record<Name, true> } {
  return { sizes: Object.fromEntries(names.map((name) => [name, true])) as Record<Name, true> }
}
