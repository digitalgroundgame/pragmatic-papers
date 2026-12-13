"use client"

import { useEffect } from "react"

/**
 * Sends a source's `[n]` in the list back to the citation the reader came from, when it's
 * cited more than once: its link goes to the first citation, and a click on a later one
 * in the text is remembered and swapped in before the browser follows the link.
 */
export function BacklinkMemory(): null {
  useEffect(() => {
    const cameFrom = new Map<string, string>()

    // Capture runs before the browser follows the link, so the hash can still change.
    const onClick = (event: MouseEvent): void => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("a[href^='#']")
      if (!link) return

      const citation = link.closest<HTMLElement>("sup[id^='footnote-ref-']")
      const index = /^#footnote-(\d+)$/.exec(link.hash)?.[1]
      if (citation && index) {
        cameFrom.set(index, citation.id)
        return
      }

      const back = link.dataset.backlink
      const id = back && cameFrom.get(back)
      if (id) link.hash = id
    }

    document.addEventListener("click", onClick, true)
    return () => document.removeEventListener("click", onClick, true)
  }, [])

  return null
}
