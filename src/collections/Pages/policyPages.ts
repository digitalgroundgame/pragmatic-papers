/** Where editors publish the site's policies, in the order they're linked. */
export const POLICY_PAGE_SLUGS = ["privacy-policy", "terms-of-use"] as const

/** The page outside the footer that links each published policy. */
const POLICY_LINKS_PATH = "/join"

/** Pages that link the page at `slug`, so its being published, renamed or removed changes them. */
export const pathsLinkingPolicy = (slug: string | null | undefined): string[] =>
  POLICY_PAGE_SLUGS.some((policy) => policy === slug) ? [POLICY_LINKS_PATH] : []
