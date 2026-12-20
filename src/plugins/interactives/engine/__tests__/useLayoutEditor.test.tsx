import { renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { LayoutEditor } from "@/plugins/interactives/engine/layoutEditor"
import {
  DEBUG_LAYOUT,
  DEBUG_PARAM,
  LAYOUT_TOOL_NOTES,
} from "@/plugins/interactives/engine/layoutTools"
import type { MapStage } from "@/plugins/interactives/engine/stage"
import { useLayoutEditor } from "@/plugins/interactives/engine/useLayoutEditor"

function fakeStage(): { stage: MapStage; setLayoutEditor: ReturnType<typeof vi.fn> } {
  const setLayoutEditor = vi.fn()
  const stage = {
    setLayoutEditor,
    editorHost: () => ({ layers: () => [] }),
  } as unknown as MapStage
  return { stage, setLayoutEditor }
}

const helper = (name: string): (() => string) | undefined =>
  (window as unknown as Record<string, (() => string) | undefined>)[name]

describe("useLayoutEditor", () => {
  it("does nothing at all without the query", async () => {
    const { stage, setLayoutEditor } = fakeStage()
    renderHook(() => useLayoutEditor(stage, false))
    await new Promise((r) => setTimeout(r, 20))
    expect(setLayoutEditor).not.toHaveBeenCalled()
    expect(helper("drilldownAnchors")).toBeUndefined()
  })

  it("loads the editor for anyone who asks, and hands them both dumps", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    const { stage, setLayoutEditor } = fakeStage()
    renderHook(() => useLayoutEditor(stage, true))
    await waitFor(() => expect(setLayoutEditor).toHaveBeenCalled())
    expect(setLayoutEditor.mock.calls[0]![0]).toBeInstanceOf(LayoutEditor)
    // Nothing dragged yet, so both dumps are empty.
    expect(helper("drilldownAnchors")?.()).toBe("{}")
    expect(helper("drilldownOffsets")?.()).toBe("{}")
    info.mockRestore()
  })

  it("puts the map back when it goes away", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => undefined)
    const { stage, setLayoutEditor } = fakeStage()
    const { unmount } = renderHook(() => useLayoutEditor(stage, true))
    await waitFor(() => expect(helper("drilldownAnchors")).toBeDefined())
    unmount()
    expect(setLayoutEditor).toHaveBeenLastCalledWith(null)
    expect(helper("drilldownAnchors")).toBeUndefined()
    expect(helper("drilldownOffsets")).toBeUndefined()
    info.mockRestore()
  })

  it("doesn't hand over an editor that loaded after the map went away", async () => {
    const { stage, setLayoutEditor } = fakeStage()
    const { unmount } = renderHook(() => useLayoutEditor(stage, true))
    unmount()
    await new Promise((r) => setTimeout(r, 20))
    expect(setLayoutEditor).toHaveBeenCalledTimes(1)
    expect(setLayoutEditor).toHaveBeenCalledWith(null)
    expect(helper("drilldownAnchors")).toBeUndefined()
  })

  it("documents itself with the query it actually watches for", () => {
    // The footer prints these, so a note naming a different switch would be worse than none.
    expect(LAYOUT_TOOL_NOTES.map((note) => String(note.value)).join(" ")).toContain(
      `?${DEBUG_PARAM}=${DEBUG_LAYOUT}`,
    )
  })
})
