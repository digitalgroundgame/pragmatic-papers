"use client"

import { useEffect } from "react"

import type { MapStage } from "./stage"

const NAMES = ["drilldownAnchors", "drilldownOffsets"] as const

const globals = (): Record<string, unknown> => window as unknown as Record<string, unknown>

/**
 * Load the layout tools and hand them to the stage, unless the hook went away first. Kept out
 * of the hook: the React Compiler skips a function with a dynamic `import()` in it.
 */
async function attachEditor(stage: MapStage, live: () => boolean): Promise<void> {
  const { LayoutEditor } = await import("./layoutEditor")
  if (!live()) return
  const editor = new LayoutEditor(stage.editorHost())
  stage.setLayoutEditor(editor)
  // The console is the whole interface. Anything cleverer would be a feature to maintain,
  // and this is a ruler.
  const dumps = [() => editor.anchorsJSON(), () => editor.offsetsJSON()]
  NAMES.forEach((name, i) => {
    globals()[name] = (): string => {
      const json = dumps[i]!()
      // eslint-disable-next-line no-console -- printing is what this tool is
      console.info(json)
      return json
    }
  })
  // eslint-disable-next-line no-console -- printing is what this tool is
  console.info(
    "[interactive-map] layout editing on. Drag a seat block, or a region's shape. " +
      "`drilldownAnchors()` prints the blocks for geometry/anchors.json; " +
      "`drilldownOffsets()` prints the shapes for geometry/offsets.json.",
  )
}

/**
 * Whether the reader has asked to drag the map's furniture around.
 *
 * Anchors and inset offsets are code — checked into `anchors.json` and `offsets.json`,
 * measured against the geometry beside them — so moving one has meant guessing numbers,
 * reloading, and guessing again. This makes the map the tool: drag, and what it prints is what
 * the file wants.
 *
 * The query is the whole gate. It keeps a reader who did not ask from meeting a map whose
 * furniture slides around under the pointer, and from downloading the tools at all: the
 * editor's module is imported only once it is asked for.
 */
export function useLayoutEditor(stage: MapStage | null, enabled: boolean): void {
  useEffect(() => {
    if (!stage || !enabled) return
    let live = true
    void attachEditor(stage, () => live)
    return () => {
      live = false
      stage.setLayoutEditor(null)
      for (const name of NAMES) delete globals()[name]
    }
  }, [stage, enabled])
}
