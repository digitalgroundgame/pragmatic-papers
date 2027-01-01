import type { Volume } from "@/payload-types"
import { DEFAULT_SITE_NAME, pageTitle, renamedTitle } from "@/utilities/siteName"
import { toRoman } from "@/utilities/toRoman"

type VolumeTitleFields = Partial<Pick<Volume, "title" | "volumeNumber" | "slug">>

/**
 * Whether a volume is a special edition: an issue put out between numbered volumes. A volume's
 * address is its number (`/volumes/56`), so one an editor gave a word address instead
 * (`/volumes/information-warfare`) is a special edition.
 */
export const isSpecialEdition = (slug: string | null | undefined): boolean =>
  Boolean(slug) && !/^\d+$/.test(slug!.trim())

/** "Volume 56", or "Special Edition": how emails and newsletter campaigns name a volume. */
export function volumeShortLabel({ volumeNumber, slug }: VolumeTitleFields): string {
  if (isSpecialEdition(slug)) return "Special Edition"
  return volumeNumber ? `Volume ${volumeNumber}` : "Volume"
}

export interface VolumeTitles {
  /**
   * "Volume LVI", or "Special Edition" for a special edition: the eyebrow over the title, or
   * the heading itself when there's no title.
   */
  label: string
  /** The editor's title without a leading "Volume LVI:", or null when nothing else is left. */
  title: string | null
  /** "Volume LVI: The Aftermath of a Blue Tsunami", for share text and the page's title. */
  full: string
}

/**
 * A volume's label and title, as its page shows them. Recent titles repeat the number
 * ("Volume LV: 8 days after the Election"), so a leading "Volume <numeral>" naming this
 * volume, in Roman or Arabic numerals, is dropped rather than said twice. A special edition
 * (see `isSpecialEdition`) is labelled "Special Edition", whatever its number, and a leading
 * "Special Edition" (or "Pragmatic Papers Special Edition") is dropped from its title the same way.
 */
export function volumeTitles({ title, volumeNumber, slug }: VolumeTitleFields): VolumeTitles {
  let rest = title?.trim() ?? ""

  if (isSpecialEdition(slug)) {
    rest = rest
      .replace(
        /^(?:the\s+)?(?:pragmatic\s+papers\s+)?special\s+edition(?![\p{L}\p{N}])[\s:.,|\-–—]*/iu,
        "",
      )
      .trim()
    const shown = rest || null
    const label = "Special Edition"
    return { label, title: shown, full: shown ? `${label}: ${shown}` : label }
  }

  const roman = volumeNumber ? toRoman(volumeNumber) : ""
  const label = roman ? `Volume ${roman}` : "Volume"

  if (volumeNumber) {
    const prefix = new RegExp(
      `^vol(?:ume|\\.)?\\s*(?:${roman}|${volumeNumber})(?![\\p{L}\\p{N}])[\\s:.,|\\-–—]*`,
      "iu",
    )
    rest = rest.replace(prefix, "").trim()
  }

  const shown = rest || null
  return { label, title: shown, full: shown ? `${label}: ${shown}` : label }
}

/** The title an empty SEO title is filled with, and the Auto-generate button writes. */
export function defaultVolumeMetaTitle(volume: VolumeTitleFields, siteName: string): string {
  return pageTitle(volumeTitles(volume).full, siteName)
}

/**
 * Whether `stored` is a title the site wrote for this volume rather than one an editor did:
 * "Volume LVI | The Pragmatic Papers" (the default before titles were shown, which every older
 * volume has stored), or "Volume LVI: <any title> | The Pragmatic Papers". The title in it may
 * be an earlier one: an autosaved draft or the edit form can hold a default written for the
 * title before a rename. A title under the site's default name counts too, from before the site
 * was given another.
 */
export function isDefaultVolumeMetaTitle(
  stored: string,
  volume: VolumeTitleFields,
  siteName: string,
): boolean {
  const { label } = volumeTitles(volume)
  return [siteName, DEFAULT_SITE_NAME].some(
    (name) =>
      stored === pageTitle(label, name) ||
      (stored.startsWith(`${label}: `) && stored.endsWith(pageTitle("", name))),
  )
}

/**
 * The page's <title>. A stored old default is read as unset, so it gains the volume's title.
 * An SEO title an editor wrote is kept.
 */
export function volumeMetaTitle(
  volume: VolumeTitleFields & Partial<Pick<Volume, "meta">>,
  siteName: string,
): string {
  const stored = volume.meta?.title?.trim()
  return stored && !isDefaultVolumeMetaTitle(stored, volume, siteName)
    ? renamedTitle(stored, siteName)
    : defaultVolumeMetaTitle(volume, siteName)
}
