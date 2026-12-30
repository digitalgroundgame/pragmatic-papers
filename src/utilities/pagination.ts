/**
 * A listing's pages after the first live under it at `/page/<n>`, so each is a path Next can
 * prerender and the edge can cache; a query string would make the whole route render per request.
 */
const PAGE_SEGMENT = "page"

/** The path of page `page` of the listing at `path`. The first page is the listing itself. */
export const paginatedPath = (path: string, page: number): string =>
  Number.isInteger(page) && page > 1 ? `${path === "/" ? "" : path}/${PAGE_SEGMENT}/${page}` : path

/**
 * The page a route's `[page]` segment names: 1 for the listing's own route, which has none,
 * and null for anything but a whole number written the one way (`2`, never `02` or `2.0`).
 */
export const parsePageParam = (param: string | undefined): number | null => {
  if (param === undefined) return 1
  return /^[1-9]\d*$/.test(param) && Number.isSafeInteger(Number(param)) ? Number(param) : null
}

/**
 * Where an old `?p=` link to a listing goes now, or null when the URL isn't one. `/search`
 * keeps `?p=`: it renders per request for its query anyway.
 */
export const legacyPageRedirect = (pathname: string, search: URLSearchParams): string | null => {
  if (!search.has("p")) return null
  const path = pathname.replace(/\/+$/, "") || "/"
  if (!/^\/(?:(?:topics|contributors)(?:\/[^/]+)?|(?!(?:search|admin)$)[^/.]+)$/.test(path))
    return null
  const page = parsePageParam(search.get("p") ?? undefined)
  const rest = new URLSearchParams(search)
  rest.delete("p")
  const query = rest.toString()
  return `${paginatedPath(path, page ?? 1)}${query ? `?${query}` : ""}`
}
