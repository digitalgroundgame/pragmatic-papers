import type { RefObject } from "react"

import type { SelectVia } from "./DrilldownSelector"
import { assetKeyFor } from "./records"
import type { ChildAssetRef, RegionIndex } from "./types"

/**
 * Where an address says the reader is: the region they have chosen, or else the map they are
 * standing on — never both, since a region already says which map it is on. A history entry
 * is measured against this rather than against the query string.
 */
export function placeOf(q: URLSearchParams): string {
  const region = q.get("region")
  return `${region ?? ""}|${region ? "" : (q.get("view") ?? "")}`
}

/** What `openRegion` needs from the map. */
export interface OpenContext {
  regions: RegionIndex
  childAssets: ChildAssetRef[]
  drillable: Set<string>
  shownParent: () => string | null
  drillIn: (parentId: string, via?: SelectVia | null) => Promise<void>
  drillOut: () => Promise<unknown>
  select: (id: string, via?: SelectVia, opts?: { force?: boolean }) => void
  /** Set while the reader is between places; see `useMapAddress`. */
  moving: RefObject<boolean>
  /** Called when a move ends, so the address is written once, where the reader landed. */
  settle: () => void
}

/**
 * What choosing a region means, wherever it is chosen from. One with a map of its own opens
 * it in a single click; one on a map the reader is not standing on is reached by moving to
 * that map first. One with no map of its own at all — a court with no territory — lives on
 * the overview, so choosing it from inside a child map means leaving that map first. Anything
 * already on screen simply selects.
 *
 * Outside a component because the React Compiler can't compile `try`/`finally` yet, and
 * would leave the whole map unmemoized. The `try` has to stay: a move with nothing to wait
 * for settles in the same tick it starts, before the reader's next click is handled.
 */
export async function openRegion(
  {
    regions,
    childAssets,
    drillable,
    shownParent,
    drillIn,
    drillOut,
    select,
    moving,
    settle,
  }: OpenContext,
  id: string,
  via: SelectVia,
  opts?: { force?: boolean },
): Promise<void> {
  if (!regions.byId[id]) return
  // The whole move is one journey: writing the states it passes through would put a map
  // the reader only crossed into their history, so the address is written once, at the end.
  const outer = moving.current
  moving.current = true
  try {
    if (drillable.has(id) && shownParent() !== id) {
      await drillIn(id, via)
      return
    }
    const key = assetKeyFor(id, regions, childAssets)
    if (key && key !== id && shownParent() !== key) await drillIn(key)
    else if (!key && shownParent() !== null) await drillOut()
  } finally {
    moving.current = outer
    if (!outer) settle()
  }
  select(id, via, opts)
}

/** What `applyAddress` needs from the map. */
export interface AddressContext {
  regions: RegionIndex
  shownParent: () => string | null
  revealRegion: (regionId: string) => Promise<boolean>
  drillIn: (parentId: string) => Promise<void>
  drillOut: () => Promise<unknown>
  deselect: () => void
  showPane: (open: boolean) => void
  /** Pin a record in the region's pane. */
  pin: (regionId: string, recordId: string) => void
  moving: RefObject<boolean>
  /** The place the address last named; see `useMapAddress`. */
  placed: RefObject<string | null>
}

/**
 * Take the reader to where an address says they are. A plain function for the same reason as
 * `openRegion`.
 */
export async function applyAddress(
  {
    regions,
    shownParent,
    revealRegion,
    drillIn,
    drillOut,
    deselect,
    showPane,
    pin,
    moving,
    placed,
  }: AddressContext,
  query: string,
): Promise<void> {
  const q = new URLSearchParams(query)
  const region = q.get("region")
  const parent = q.get("view")
  const record = q.get("record")
  moving.current = true
  try {
    if (region && regions.byId[region]) {
      await revealRegion(region)
      // Revealing a region opens the pane, which is only right if the address agrees. A
      // pinned record agrees by itself: the card it names lives in the pane.
      showPane(q.get("pane") === "1" || !!record)
      if (record) pin(region, record)
      return
    }
    deselect()
    // Against the stage, not against state: on a remount the address has already been
    // applied to a stage that no longer exists.
    if (parent && parent !== shownParent()) await drillIn(parent)
    else if (!parent && shownParent()) await drillOut()
    // Only when the address asks for it: a bare arrival names nothing, and closing the
    // pane here would do it over a reader who had just opened it.
    if (q.get("pane") === "1") showPane(true)
  } finally {
    moving.current = false
    placed.current = placeOf(q)
  }
}

/** Where the reader is, as `DrilldownMapClient` holds it. */
export interface Place {
  selected: string | null
  parentId: string | null
  paneOpen: boolean
  pinned: string | null
}

/**
 * The address for `place`, written over `location`'s query: `region` is the one selected,
 * `view` the map they stand on with nothing selected, `pane` whether the pane is open and
 * `record` the pinned card. `write` is null when the address already says so, and `step` says
 * whether it is a move worth going back from (`pushState`) or only a rephrasing of the place
 * last named (`replaceState`). `place` is what to remember as last named.
 */
export function addressFor(
  location: Pick<Location, "pathname" | "search" | "hash">,
  { selected, parentId, paneOpen, pinned }: Place,
  placed: string | null,
): { place: string; write: { url: string; step: boolean } | null } {
  const q = new URLSearchParams(location.search)
  const before = q.toString()
  const set = (key: string, value: string | null): void => {
    if (value) q.set(key, value)
    else q.delete(key)
  }
  // Two questions, two keys: where the reader is — a selected region, which already says
  // which map it is on, or else the map itself, never both — and whether the pane is open.
  // Implying the second from which of the first two was written made closing the pane on a
  // circuit look like going somewhere.
  set("region", selected)
  set("view", selected ? null : parentId)
  set("pane", paneOpen ? "1" : null)
  set("record", selected && paneOpen ? pinned : null)
  const after = q.toString()
  // Moving the map or the pane is a step worth going back from; re-pinning a card is not,
  // and nor is saying the same place a second way.
  const place = placeOf(q)
  const step = placed !== null && placed !== place
  if (after === before) return { place, write: null }
  const url = `${location.pathname}${after ? `?${after}` : ""}${location.hash}`
  return { place, write: { url, step } }
}
