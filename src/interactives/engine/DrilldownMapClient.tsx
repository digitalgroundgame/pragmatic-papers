"use client"

import React, { useEffect, useRef, useState } from "react"

import { useIsMobile } from "@/hooks/use-mobile"
import { cn } from "@/utilities/utils"

import { AssetLoader } from "./assetLoader"
import { DrilldownPane, type DrilldownPaneHandle } from "./DrilldownPane"
import { DrilldownSearch } from "./DrilldownSearch"
import { DrilldownSelector, type SelectVia } from "./DrilldownSelector"
import { DrilldownToolbar } from "./DrilldownToolbar"
import { DrilldownTooltip, type DrilldownTooltipHandle } from "./DrilldownTooltip"
import { assetKeyFor, recordsFor } from "./records"
import { buildRegionIndex, displayFacts } from "./regions"
import type { SearchResult } from "./search"
import { DrilldownSelectionProvider } from "./selection"
import { DEBUG_LAYOUT, DEBUG_PARAM } from "./layoutTools"
import { openRegion } from "./navigation"
import { type MapStage, ZOOM_MAX, ZOOM_STEP } from "./stage"
import { useFullscreen } from "./useFullscreen"
import { useLayoutEditor } from "./useLayoutEditor"
import { useMapAddress } from "./useMapAddress"
import { useMapStage } from "./useMapStage"
import { useRailPane } from "./useRailPane"
import { useRegionAssets } from "./useRegionAssets"
import { useSelection } from "./useSelection"
import type { ChildAssetRef, DrilldownAsset, RegionIndex, RegionInfo } from "./types"

export interface DrilldownMapClientProps {
  /** The overview asset with path data stripped — geometry lives in the server-rendered SVG. */
  overview: DrilldownAsset
  childAssets: ChildAssetRef[]
  /** Empty-state text for the pane. */
  emptyHint?: string
  /**
   * Turns on record search. `url` serves the index (`DrilldownSearch`); `label` names it in
   * the interactive's own vocabulary ("Search judges"). Omitted, no search box is rendered.
   */
  search?: { url: string; label?: string }
  /**
   * Shown in the pane before a region is chosen: an overview of the whole dataset. Reaches the
   * map's selection through `useDrilldownSelection`, so a reader can go from it to a region.
   */
  summary?: React.ReactNode
  /** The server-rendered overview layer. */
  children: React.ReactNode
}

interface View {
  parentId: string | null
}

export function blockIdsFor(
  view: View,
  regions: RegionIndex,
  loaded: Record<string, DrilldownAsset>,
): string[] {
  // The overview draws the top level and nothing else. A region whose children have no map of
  // their own draws them when the reader opens it, like any other region's children.
  if (!view.parentId) return regions.topLevel
  const children = regions.childrenOf[view.parentId] ?? []
  const asset = loaded[view.parentId]
  const hasGeometry = asset ? asset.paths.some((p) => p.id) : false
  // The parent leads its own children. One with no child geometry keeps the overview on
  // screen instead, and its children join the top-level blocks at their declared anchors.
  return hasGeometry ? [view.parentId, ...children] : [...regions.topLevel, ...children]
}

export function DrilldownMapClient({
  overview,
  childAssets,
  emptyHint,
  search,
  summary,
  children,
}: DrilldownMapClientProps): React.ReactElement {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const viewportRef = useRef<HTMLDivElement | null>(null)
  const layersRef = useRef<HTMLDivElement | null>(null)
  const stageRef = useRef<MapStage | null>(null)
  const paneRef = useRef<DrilldownPaneHandle | null>(null)
  const [loader] = useState(() => new AssetLoader())
  const isMobile = useIsMobile()
  const { full, toggleFull } = useFullscreen(rootRef)
  const rail = useRailPane(isMobile)
  const {
    railChoice,
    railOpen,
    railId,
    paneOpen,
    setPaneOpen,
    paneId,
    showRail,
    showPane,
    unfoldToSearch,
  } = rail
  const { loaded, loadState, ensureAsset } = useRegionAssets(loader, childAssets)
  const [view, setView] = useState<View>({ parentId: null })

  // The tooltip is driven straight rather than through state: it follows a pointer, and a
  // pointer reports itself far more often than anything above it has anything new to say.
  const tooltipRef = useRef<DrilldownTooltipHandle | null>(null)
  // How far the camera has moved in, mirrored from the stage so the controls can say whether
  // there is anything to pan around or come back from.
  const [zoom, setZoom] = useState(1)
  const [busy, setBusy] = useState(false)
  // The one region showing its children in the rail. One at a time: 94 districts open at once
  // turn it into a scroll with no landmarks. Drilling in opens that branch, and fetches it.
  const [expanded, setExpanded] = useState<string | null>(null)
  // Set while the reader is between places — a move in flight, or the address being read
  // back; `settled` is bumped when a move ends. See `useMapAddress`.
  const moving = useRef(false)
  const [settled, setSettled] = useState(0)

  const regions = buildRegionIndex([overview, ...Object.values(loaded)])
  const { selected, pinned, setPinned, pinRequest, requestPin, arrive, select, deselect } =
    useSelection({ regions, childAssets, ensureAsset, rail, rootRef, paneRef })
  // Read once, from the address the page was opened at: a tool an editor arrives with, not a
  // mode to toggle. See `useLayoutEditor`.
  const [layoutEditing] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get(DEBUG_PARAM) === DEBUG_LAYOUT,
  )

  const drillable = new Set(childAssets.map((a) => a.regionId))

  // ---- navigation --------------------------------------------------------------------------

  /**
   * Which map the stage is actually showing, which React state can be wrong about: a rebuilt
   * stage (Strict Mode, a new overview asset) starts at the overview however far the reader
   * had drilled, and every guard reading state would agree they were already there.
   */
  const shownParent = (): string | null => stageRef.current?.currentParent ?? null

  const drillOut = async (): Promise<"done" | "fallback" | "cancelled"> => {
    const stage = stageRef.current
    if (!stage) return "cancelled"
    setPaneOpen(false)
    arrive(null, null)
    setPinned(null)
    setView({ parentId: null })
    setBusy(true)
    const how = await stage.drillOut()
    setBusy(false)
    if (how === "cancelled") return how
    stage.renderBlocks(blockIdsFor({ parentId: null }, regions, loaded))
    return how
  }

  /**
   * Move into a region's own map. `via` is set when the reader asked for the *region* and not
   * merely for its map — clicking a circuit — and then it stays selected through the morph, so
   * the pane that greets them on arrival is the circuit's own bench.
   */
  const drillIn = async (parentId: string, via: SelectVia | null = null) => {
    const stage = stageRef.current
    if (!stage) return
    if (view.parentId === parentId && shownParent() === parentId) {
      setPaneOpen(false)
      return
    }
    // Crossing from one child map to another is one movement (`crossTo`), not a drill out
    // and a drill in. The asset comes first: there is nothing to cross to until it has.
    const crossing = shownParent() !== null && shownParent() !== parentId
    const asset = await ensureAsset(parentId)
    if (!asset || !stageRef.current) {
      // The map could not be fetched, but the region was still asked for: open the pane on
      // it, where the error and the drill button — now a retry — are shown.
      if (via) select(parentId, via)
      return
    }
    setExpanded(parentId)
    showPane(via !== null)
    arrive(via ? parentId : null, via)
    // The state update carrying this asset has not committed yet.
    const merged = buildRegionIndex([overview, ...Object.values(loaded), asset])
    stage.setRegions(merged)
    setView({ parentId })
    setBusy(true)
    const how = crossing
      ? await stage.crossTo(parentId, asset)
      : await stage.drillIn(parentId, asset)
    setBusy(false)
    if (how === "cancelled") return
    // The morph clears the map's own highlight; put it back on the region the reader chose.
    if (via) stage.setSelected(parentId)
    stage.renderBlocks(blockIdsFor({ parentId }, merged, { ...loaded, [parentId]: asset }))
    // A region with no map of its own has just brought the country back, and its bench is
    // the only thing on it that changed.
    if (how === "no-geometry") stage.focusOn(parentId)
  }

  /** Choose a region, from wherever it's chosen: see `openRegion`. */
  const open = (id: string, via: SelectVia = "pointer", opts?: { force?: boolean }) =>
    openRegion(
      {
        regions,
        childAssets,
        drillable,
        shownParent,
        drillIn,
        drillOut,
        select,
        moving,
        settle: () => setSettled((n) => n + 1),
      },
      id,
      via,
      opts,
    )

  /** Show the map the region sits on, then select it. Returns false for an unknown region. */
  const revealRegion = async (regionId: string): Promise<boolean> => {
    if (!regions.byId[regionId]) return false
    await open(regionId, "keyboard", { force: true })
    return true
  }

  // A search result names a record, not a region. The pane does the pinning once the region's
  // asset has arrived, so a result in a region not loaded yet still lands on the right card.
  const revealRecord = async (result: SearchResult) => {
    if (!(await revealRegion(result.region))) return
    // The selection above is what clears a pin left on another region, so pin after it.
    requestPin(result.region, result.id)
  }

  /** Open a region's children in the rail — closing whichever was open — or close its own. */
  const toggleExpanded = (id: string) => {
    setExpanded((cur) => (cur === id ? null : id))
    if (expanded !== id) void ensureAsset(id)
  }

  const { restore } = useMapAddress(
    { selected, parentId: view.parentId, paneOpen, pinned },
    settled,
    {
      regions,
      shownParent,
      revealRegion,
      drillIn,
      drillOut,
      deselect,
      showPane,
      pin: (regionId, recordId) => {
        requestPin(regionId, recordId)
        setPinned(recordId)
      },
      moving,
    },
  )

  // ---- stage lifecycle ---------------------------------------------------------------------

  const mounted = useMapStage({
    stageRef,
    viewportRef,
    layersRef,
    overview,
    onHover: (id, point) => {
      const region = id ? (regions.byId[id] ?? null) : null
      tooltipRef.current?.point(region && { label: region.label, summary: region.summary }, point)
    },
    onSelect: (id, via) => void open(id, via),
    onCamera: setZoom,
    // Only now can a drill run, so this is where a deep link is honoured.
    onReady: () => void restore(),
  })
  useLayoutEditor(mounted, layoutEditing)

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    stage.setRegions(regions)
    // Blocks are drawn into whichever layer the stage has up, so the set of them is chosen
    // from the same place: taken from `view`, a stage that never reached that map would draw
    // a child's blocks across the overview at anchors measured for a map not on screen.
    if (!busy) stage.renderBlocks(blockIdsFor({ parentId: stage.currentParent }, regions, loaded))
  }, [regions, view, loaded, busy])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    stage.setSelected(selected)
    // A court with no territory is a block standing in the sea, and moving in a little is
    // what answers "where is it". Everything else has a shape to light up.
    if (selected && !stage.drawsShape(selected)) stage.focusOn(selected)
    else stage.clearSentCamera()
  }, [selected])

  /**
   * The map's shortcuts, live while focus is inside it — elsewhere on the page these keys
   * belong to whatever the reader is using, and inside a text field they belong to the text.
   *
   * The arrows are the exception to "inside it": at rest they are how the rail's tree is
   * walked, so they only pan once there is a map larger than the frame to pan around, and only
   * from the map itself.
   */
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const from = e.target instanceof Element ? e.target : null
    if (from?.closest("input, textarea, select, [contenteditable='true']")) return
    const stage = stageRef.current
    const pan = (dx: number, dy: number): void => {
      if (!stage || stage.zoom <= 1 || !from?.closest("[data-drilldown-viewport]")) return
      e.preventDefault()
      stage.panBy(dx * stage.panStep, dy * stage.panStep)
    }
    switch (e.key) {
      case "Escape":
        if (paneOpen || !view.parentId) return
        e.preventDefault()
        void drillOut()
        return
      case "f":
      case "F":
        e.preventDefault()
        toggleFull()
        return
      case "+":
      case "=":
        e.preventDefault()
        stage?.zoomBy(ZOOM_STEP)
        return
      case "-":
      case "_":
        e.preventDefault()
        stage?.zoomBy(1 / ZOOM_STEP)
        return
      case "0":
        e.preventDefault()
        stage?.resetCamera()
        return
      case "ArrowLeft":
        return pan(-1, 0)
      case "ArrowRight":
        return pan(1, 0)
      case "ArrowUp":
        return pan(0, -1)
      case "ArrowDown":
        return pan(0, 1)
      default:
        return
    }
  }

  // ---- derived view model ------------------------------------------------------------------

  const selectedRegion = selected ? (regions.byId[selected] ?? null) : null
  const selectedKey = selected ? assetKeyFor(selected, regions, childAssets) : null
  const selectedAsset = selectedKey ? (loaded[selectedKey] ?? null) : null
  const recordsState: "idle" | "loading" | "error" =
    selectedKey && loadState[selectedKey] ? loadState[selectedKey]! : "idle"
  const records = selected
    ? recordsFor(selected, overview, selectedAsset)
    : { seats: [], display: null, associates: [] }
  const payloadFor = (regionId: string | null) => {
    const key = regionId ? assetKeyFor(regionId, regions, childAssets) : null
    const asset = key ? loaded[key] : undefined
    return asset?.payload?.facts || asset?.payload?.seats ? asset.payload : overview.payload
  }
  /**
   * Where the reader is, from the whole map down: the deepest thing they have chosen, with its
   * ancestors as the way back and the overview as the icon at the head.
   */
  const trail = (() => {
    const path: RegionInfo[] = []
    const seen = new Set<string>()
    let cur: string | null = ((paneOpen && selected) || view.parentId) ?? null
    while (cur && !seen.has(cur)) {
      seen.add(cur)
      const region = regions.byId[cur]
      if (region) path.unshift(region)
      cur = region?.parentId ?? null
    }
    return path
  })()
  const canDrill =
    !!selectedRegion &&
    view.parentId !== selectedRegion.id &&
    (drillable.has(selectedRegion.id) || (regions.childrenOf[selectedRegion.id]?.length ?? 0) > 0)

  const pane = (
    <DrilldownPane
      ref={paneRef}
      emptyHint={emptyHint}
      summary={summary}
      pinRequest={pinRequest && pinRequest.regionId === selected ? pinRequest : null}
      onPin={setPinned}
      region={selectedRegion}
      facts={selectedRegion ? displayFacts(selectedRegion, payloadFor(selectedRegion.id)) : []}
      lookups={overview.payload?.lookups}
      records={records}
      recordsState={recordsState}
      open={paneOpen}
      canDrill={canDrill}
      onDrill={() => selectedRegion && void drillIn(selectedRegion.id)}
    />
  )

  const selection = { selected, select: (id: string) => void revealRegion(id) }

  return (
    <DrilldownSelectionProvider value={selection}>
      <div
        ref={rootRef}
        data-drilldown-map=""
        onKeyDown={onKeyDown}
        // The stage's height, which the map letterboxes inside and the rail is capped to.
        // What fullscreen does to it is a `:fullscreen` rule in `styles.css`.
        className="flex flex-col gap-3 [--drilldown-stage-h:clamp(18rem,78vw,26rem)] md:[--drilldown-stage-h:clamp(26rem,70vh,42rem)]"
      >
        {/* The rail rides beside the map from tablet up, and above it on a phone. */}
        <div className="flex min-w-0 flex-col gap-1 md:flex-row md:items-start">
          {/* Folded, the rail keeps a column of numerals, so changing circuit stays one
              press. Above the map there is no narrow column to keep, so there it folds away
              along its height — `0fr → 1fr`, the same trick the branches use. */}
          <div
            id={railId}
            // Folded is not hidden on a wide screen: the glyphs are the point of folding.
            inert={(!railOpen && isMobile) || undefined}
            className={cn(
              "grid motion-safe:transition-[grid-template-rows,width] motion-safe:duration-200 motion-safe:ease-out",
              "grid-cols-[1fr]",
              railChoice === null
                ? "grid-rows-[0fr] md:w-56 md:grid-rows-[1fr] lg:w-64"
                : railChoice
                  ? "grid-rows-[1fr] md:w-56 lg:w-64"
                  : "grid-rows-[0fr] md:w-9 md:grid-rows-[1fr]",
            )}
          >
            {/* The clip is the rail's exact box, so a focus ring or a shadow was cut off at
                the edge; padding gives it room, and the column's own width carries it rather
                than a negative margin, which would let the rail spill past its column and
                scroll the page sideways. Only while open above the map, where folding goes to
                no height and the padding box would show four pixels of the selected row. */}
            <div className={cn("min-h-0 min-w-0 overflow-hidden md:p-1", railOpen && "p-1")}>
              <DrilldownSelector
                regions={regions}
                view={view}
                selected={selected}
                drillable={drillable}
                expanded={expanded}
                onSelect={(id, via) => void open(id, via)}
                onToggle={toggleExpanded}
                onBack={() => void drillOut()}
                icons={overview.payload?.icons}
                search={
                  search && (
                    <DrilldownSearch
                      url={search.url}
                      label={search.label}
                      regions={regions}
                      onSelect={(r) => void revealRecord(r)}
                    />
                  )
                }
                collapsed={!railOpen}
                onSearch={search ? unfoldToSearch : undefined}
                className="w-full"
              />
            </div>
          </div>
          <div
            ref={viewportRef}
            data-drilldown-viewport=""
            data-view={view.parentId ? "child" : "overview"}
            aria-busy={busy || undefined}
            // Focusable by script only, so the map gains no tab stop of its own but does take
            // focus when a reader touches it — which is what puts the shortcuts within reach
            // without them having to tab to a region first.
            tabIndex={-1}
            onPointerDown={(e) => {
              // The map itself, not the controls over it: a button pressed here must keep the
              // focus it was given, or a keyboard reader loses their place in the bar.
              if (!(e.target instanceof Element) || !e.target.closest("[data-drilldown-layer]"))
                return
              viewportRef.current?.focus({ preventScroll: true })
            }}
            className={cn(
              // The map keeps its whole height and gives up width instead. `flex-1` only
              // from `md`, where the row flexes across; on a phone it is a column, and a basis
              // of zero there is a map of no height at all.
              "bg-muted/30 @container relative h-(--drilldown-stage-h) min-w-0 overflow-hidden rounded-sm md:flex-1",
              // The ring on the map itself; the hover outline follows focus in stage.ts.
              "has-[path[tabindex]:focus-visible]:outline-ring has-[path[tabindex]:focus-visible]:outline-2 has-[path[tabindex]:focus-visible]:outline-offset-2",
            )}
          >
            <DrilldownToolbar
              railOpen={railOpen}
              railId={railId}
              onToggleRail={() => showRail(!railOpen)}
              trail={trail}
              onTrailRoot={() => {
                void drillOut()
                // The rail is left as the reader had it: folded it is still a column of
                // regions to choose from.
                showPane(false)
              }}
              onTrailItem={(id) => void open(id, "keyboard")}
              zoom={zoom}
              zoomMax={ZOOM_MAX}
              onZoomOut={() => stageRef.current?.zoomBy(1 / ZOOM_STEP)}
              onZoomIn={() => stageRef.current?.zoomBy(ZOOM_STEP)}
              onZoomReset={() => stageRef.current?.resetCamera()}
              paneOpen={paneOpen}
              paneId={paneId}
              onTogglePane={() => showPane(!paneOpen)}
              full={full}
              onToggleFull={toggleFull}
            />
            {children}
            <div ref={layersRef} data-drilldown-layers="" />
          </div>
          {/* Beside the map, not beneath it, where its height always cost the map more than
              it could spare. It folds along its width here and its height on a phone. */}
          <div
            id={paneId}
            // Closed means nothing to act on only when there is no landing summary either —
            // otherwise this made every seat in it unclickable, since `inert` disables the
            // whole subtree regardless of what is actually drawn inside it.
            inert={(!paneOpen && !summary) || undefined}
            className={cn(
              "grid min-w-0 motion-safe:transition-[grid-template-columns,grid-template-rows] motion-safe:duration-200 motion-safe:ease-out",
              // A landing summary needs the same room a selected region's sheet gets — the
              // 0fr column this collapses to otherwise doesn't stop it rendering, only stops
              // it being reachable: its fixed sheet width still lays out past the column's
              // clipped edge, off both the scrollable page and the click a reader makes at it.
              paneOpen || summary
                ? "grid-cols-[1fr] grid-rows-[1fr]"
                : "grid-cols-[1fr] grid-rows-[0fr] md:grid-cols-[0fr] md:grid-rows-[1fr]",
            )}
          >
            {/* Room for a ring while it is open; none when it is folded, or four pixels of
                the pane's own border would show against the map. */}
            <div className={cn("min-h-0 min-w-0 overflow-hidden", paneOpen && "-m-1 p-1")}>
              <div
                data-drilldown-sheet=""
                data-open={paneOpen ? "" : undefined}
                className="bg-card border-border flex min-h-0 flex-col rounded-sm border md:h-(--drilldown-stage-h) md:w-90"
              >
                {pane}
              </div>
            </div>
          </div>
        </div>
      </div>
      <DrilldownTooltip ref={tooltipRef} />
    </DrilldownSelectionProvider>
  )
}
