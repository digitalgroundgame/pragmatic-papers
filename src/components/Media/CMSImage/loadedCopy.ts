interface Copy {
  url: string
  width: number
}

let indexed = { key: "", copies: new Map<string, Copy>() }

function parse(name: string): URL | null {
  try {
    return new URL(name)
  } catch {
    return null
  }
}

function index(entries: PerformanceEntryList): Map<string, Copy> {
  const copies = new Map<string, Copy>()
  for (const { name } of entries) {
    const url = parse(name)
    if (url?.pathname !== "/_next/image") continue
    const src = url.searchParams.get("url")
    const width = Number(url.searchParams.get("w"))
    if (!src || !width) continue
    const best = copies.get(src)
    if (!best || width > best.width) copies.set(src, { url: url.pathname + url.search, width })
  }
  return copies
}

/**
 * The widest copy of `src` the image optimizer has already sent this page, from the browser's
 * resource timings: a smaller copy is still sharper than the blur, and it's in the cache.
 */
export function loadedCopy(src: string): string | null {
  if (typeof performance === "undefined" || !performance.getEntriesByType) return null
  const entries = performance.getEntriesByType("resource")
  const key = `${entries.length} ${entries.at(-1)?.name ?? ""}`
  if (key !== indexed.key) indexed = { key, copies: index(entries) }
  return indexed.copies.get(src)?.url ?? null
}
