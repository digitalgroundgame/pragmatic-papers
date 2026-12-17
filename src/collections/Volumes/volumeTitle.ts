import type { Volume } from "@/payload-types"
import { toRoman } from "@/utilities/toRoman"

const SITE_NAME = "The Pragmatic Papers"

export interface VolumeTitles {
  /** "Volume LVI": the eyebrow over the title, or the heading itself when there's no title. */
  label: string
  /** The editor's title without a leading "Volume LVI:", or null when nothing else is left. */
  title: string | null
  /** "Volume LVI: The Aftermath of a Blue Tsunami", for share text and the page's title. */
  full: string
}

/**
 * A volume's number and title, as its page shows them. Recent titles repeat the number
 * ("Volume LV: 8 days after the Election"), so a leading "Volume <numeral>" naming this
 * volume, in Roman or Arabic numerals, is dropped rather than said twice.
 */
export function volumeTitles({
  title,
  volumeNumber,
}: Partial<Pick<Volume, "title" | "volumeNumber">>): VolumeTitles {
  const roman = volumeNumber ? toRoman(volumeNumber) : ""
  const label = roman ? `Volume ${roman}` : "Volume"

  let rest = title?.trim() ?? ""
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
export function defaultVolumeMetaTitle(
  volume: Partial<Pick<Volume, "title" | "volumeNumber">>,
): string {
  return `${volumeTitles(volume).full} | ${SITE_NAME}`
}

/**
 * Whether `stored` is a title the site wrote for this volume rather than one an editor did:
 * "Volume LVI | The Pragmatic Papers" (the default before titles were shown, which every older
 * volume has stored), or "Volume LVI: <any title> | The Pragmatic Papers". The title in it may
 * be an earlier one: an autosaved draft or the edit form can hold a default written for the
 * title before a rename.
 */
export function isDefaultVolumeMetaTitle(
  stored: string,
  volume: Partial<Pick<Volume, "title" | "volumeNumber">>,
): boolean {
  const { label } = volumeTitles(volume)
  return (
    stored === `${label} | ${SITE_NAME}` ||
    (stored.startsWith(`${label}: `) && stored.endsWith(` | ${SITE_NAME}`))
  )
}

/**
 * The page's <title>. A stored old default is read as unset, so it gains the volume's title.
 * An SEO title an editor wrote is kept.
 */
export function volumeMetaTitle(
  volume: Partial<Pick<Volume, "title" | "volumeNumber" | "meta">>,
): string {
  const stored = volume.meta?.title?.trim()
  return stored && !isDefaultVolumeMetaTitle(stored, volume)
    ? stored
    : defaultVolumeMetaTitle(volume)
}
