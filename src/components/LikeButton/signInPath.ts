/** The article a like's sign-in comes back to, in `/join`'s query. */
const ARTICLE_PARAM = "article"

/** The id of the Like button, which signing in from it comes back to. */
export const LIKE_ANCHOR = "like"

/** Where a signed-out reader goes to like an article: Join, which brings them back to it. */
export const signInToLike = (slug: string): string =>
  `/join?${ARTICLE_PARAM}=${encodeURIComponent(slug)}`

/**
 * The article to go back to from `/join`'s query, or null. Only a slug is read, never a URL,
 * so a link to `/join` can't send someone who signs in to another site.
 */
export function articleToReturnTo(search: string): { slug: string; path: string } | null {
  const slug = new URLSearchParams(search).get(ARTICLE_PARAM)
  if (!slug || !/^[\w-]+$/.test(slug)) return null
  return { slug, path: `/articles/${slug}#${LIKE_ANCHOR}` }
}
