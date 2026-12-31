/** The site's name until an admin saves another in System → Settings → General. */
export const DEFAULT_SITE_NAME = "The Pragmatic Papers"

/** "Search | The Pragmatic Papers": a page's `<title>`. */
export const pageTitle = (title: string, siteName: string): string => `${title} | ${siteName}`

/**
 * A stored SEO title under the site's current name. Auto-generated titles are saved with the
 * name in them, so ones from before a rename end in the default.
 */
export const renamedTitle = (stored: string, siteName: string): string => {
  if (stored === DEFAULT_SITE_NAME) return siteName
  const suffix = pageTitle("", DEFAULT_SITE_NAME)
  return stored.endsWith(suffix) ? pageTitle(stored.slice(0, -suffix.length), siteName) : stored
}
