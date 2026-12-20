"use client"

import { useEffect, useEffectEvent, useRef } from "react"

import { addressFor, type AddressContext, applyAddress, type Place } from "./navigation"

export interface MapAddress {
  /** Take the reader to where the page's address says, then start writing it. Called from an
   *  effect once the stage can drill, which is the first moment a deep link can be honoured. */
  restore(): Promise<void>
}

/**
 * The URL as the map's address. Written by hand rather than through the router: this is the
 * same document either way, and a navigation would re-run the page's fetch for the same
 * markup. Read back on `restore` and whenever the reader moves through history.
 *
 * `settled` is bumped when a move ends; while `target.moving` is set the address isn't
 * written, so it records where the reader lands, never the steps taken to get there: reaching
 * a district is one click and one entry to go back from.
 */
export function useMapAddress(
  { selected, parentId, paneOpen, pinned }: Place,
  settled: number,
  target: Omit<AddressContext, "placed">,
): MapAddress {
  /** Nothing is written until the address has been read, or the read would erase itself. */
  const restored = useRef(false)
  /**
   * The place the address last named, so a write that only rephrases it is not a step taken.
   * A flag for "just restored" cannot do this job: a bare arrival needs no tidying, so nothing
   * clears it, and it swallows the reader's first real move instead — which is the entry Back
   * needs.
   */
  const placed = useRef<string | null>(null)
  const { moving } = target

  const apply = (query: string) => applyAddress({ ...target, placed }, query)

  const onPop = useEffectEvent(() => void apply(window.location.search))
  useEffect(() => {
    const listener = (): void => onPop()
    window.addEventListener("popstate", listener)
    return () => window.removeEventListener("popstate", listener)
  }, [])

  useEffect(() => {
    if (!restored.current || moving.current) return
    const { place, write } = addressFor(
      window.location,
      { selected, parentId, paneOpen, pinned },
      placed.current,
    )
    placed.current = place
    if (write) window.history[write.step ? "pushState" : "replaceState"](null, "", write.url)
  }, [parentId, selected, paneOpen, pinned, settled, moving])

  const restore = () =>
    apply(window.location.search).finally(() => {
      restored.current = true
    })

  return { restore }
}
