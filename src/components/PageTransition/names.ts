/** The parts of a page that morph from the card that opened it. */
export type SharedPart = "image" | "title"

/** The paths whose pages take part: an article's and a volume's. */
const SHARED_PATH = /^\/(articles|volumes)\/([^/?#]+)\/?$/

/**
 * The view transition name of a part of the page at `path`, which its card and its page both
 * use, so the browser pairs them. `null` for a path whose page doesn't take part.
 */
export function sharedName(path: string, part: SharedPart): string | null {
  const match = SHARED_PATH.exec(path)
  if (!match) return null
  const [, section, slug] = match
  // A custom ident: letters, digits and hyphens are always safe.
  const ident = slug!.toLowerCase().replace(/[^a-z0-9-]+/g, "-")
  return `${section}-${ident}-${part}`
}

/**
 * Hands each name out once per render: two elements with one name on a page abort the
 * browser's transition. The first to ask (the page's own hero, or the first card) wins.
 */
export function claimName(claimed: Set<string>, name: string): boolean {
  if (claimed.has(name)) return false
  claimed.add(name)
  return true
}
