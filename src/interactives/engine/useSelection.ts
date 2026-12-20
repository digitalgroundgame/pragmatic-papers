"use client"

import { useEffect, useEffectEvent, useRef, useState } from "react"

import type { DrilldownPaneHandle, PinRequest } from "./DrilldownPane"
import type { SelectVia } from "./DrilldownSelector"
import { assetKeyFor } from "./records"
import type { RegionAssets } from "./useRegionAssets"
import type { RailPane } from "./useRailPane"
import type { ChildAssetRef, RegionIndex } from "./types"

export interface SelectionDeps {
  regions: RegionIndex
  childAssets: ChildAssetRef[]
  ensureAsset: RegionAssets["ensureAsset"]
  rail: Pick<RailPane, "paneOpen" | "setPaneOpen" | "setRailChoice" | "showPane">
  /** The map's root, where focus is handed back to the selector on a deselect. */
  rootRef: React.RefObject<HTMLElement | null>
  paneRef: React.RefObject<DrilldownPaneHandle | null>
}

export interface Selection {
  selected: string | null
  /** The record the reader has pinned in the pane, mirrored here only so the URL can carry it. */
  pinned: string | null
  setPinned: React.Dispatch<React.SetStateAction<string | null>>
  /** A record to pin once its region's pane has it; the pane does the pinning. */
  pinRequest: (PinRequest & { regionId: string }) | null
  requestPin(regionId: string, recordId: string): void
  /** Set the selection a move arrives at, without opening the pane; `via` says how the
   *  region was asked for, when it was. */
  arrive(id: string | null, via: SelectVia | null): void
  /** Select a region on the map already on screen; `force` keeps an open pane open. */
  select(id: string, via?: SelectVia, opts?: { force?: boolean }): void
  deselect(): void
}

/**
 * The selected region and the record pinned in its pane. A keyboard selection moves focus
 * into the pane it opened, and Escape closes an open pane from anywhere on the page.
 */
export function useSelection({
  regions,
  childAssets,
  ensureAsset,
  rail: { paneOpen, setPaneOpen, setRailChoice, showPane },
  rootRef,
  paneRef,
}: SelectionDeps): Selection {
  const [selected, setSelected] = useState<string | null>(null)
  const [pinRequest, setPinRequest] = useState<(PinRequest & { regionId: string }) | null>(null)
  const [pinned, setPinned] = useState<string | null>(null)
  const lastVia = useRef<SelectVia>("pointer")
  const pinNonce = useRef(0)

  const focusSelectorItem = (id: string | null) => {
    if (!id || !rootRef.current) return
    const items = rootRef.current.querySelectorAll<HTMLButtonElement>(
      "[data-drilldown-selector] button[data-region-item]",
    )
    for (const item of items) if (item.dataset.regionItem === id) return item.focus()
  }

  const deselect = () => {
    setSelected((cur) => {
      // Hand focus back to where the selection is made from, so Escape/× do not drop it.
      if (cur && rootRef.current?.contains(document.activeElement)) focusSelectorItem(cur)
      return null
    })
    setPinned(null)
    setPaneOpen(false)
  }

  const select = (
    id: string,
    via: SelectVia = "pointer",
    { force = false }: { force?: boolean } = {},
  ) => {
    if (!regions.byId[id]) return
    lastVia.current = via
    // A pin belongs to the region it was made for; selecting elsewhere drops it.
    setPinRequest((cur) => (cur && cur.regionId !== id ? null : cur))
    setPinned(null)
    setSelected((cur) => {
      if (cur === id) {
        // `force` is for a search result: landing on the region it is already on must not
        // toggle the pane shut.
        setPaneOpen((open) => {
          const next = force || !open
          if (next) setRailChoice(false)
          return next
        })
        return id
      }
      showPane(true)
      return id
    })
    const key = assetKeyFor(id, regions, childAssets)
    if (key) void ensureAsset(key)
  }

  const arrive = (id: string | null, via: SelectVia | null) => {
    if (via) lastVia.current = via
    setSelected(id)
  }

  const requestPin = (regionId: string, recordId: string) => {
    pinNonce.current += 1
    setPinRequest({ regionId, recordId, nonce: pinNonce.current })
  }

  // A keyboard selection moves focus into the pane it opened, since a keyboard reader has no
  // other way there. A pointer selection moves nothing: the map is what they are looking at.
  useEffect(() => {
    if (!selected || !paneOpen) return
    if (lastVia.current === "keyboard") paneRef.current?.focusHeading()
  }, [selected, paneOpen, paneRef])

  const onEscape = useEffectEvent(() => deselect())
  useEffect(() => {
    if (!paneOpen) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onEscape()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [paneOpen])

  return {
    selected,
    pinned,
    setPinned,
    pinRequest,
    requestPin,
    arrive,
    select,
    deselect,
  }
}
