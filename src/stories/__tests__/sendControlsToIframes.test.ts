// @vitest-environment jsdom
import { RESET_STORY_ARGS, UPDATE_STORY_ARGS } from "storybook/internal/core-events"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { sendControlsToIframes } from "../isolatedDocs"

function fakeChannel() {
  const all: Record<string, ((payload: unknown) => void)[]> = {}
  return {
    on: (event: string, listener: (payload: unknown) => void) => {
      ;(all[event] ??= []).push(listener)
    },
    listeners: (event: string) => all[event],
    emit: vi.fn((event: string, payload: unknown) => all[event]?.forEach((l) => l(payload))),
  }
}

/** A story's iframe on the docs page, with the channel Storybook gives its window. */
function addStory(id: string) {
  const frame = document.createElement("iframe")
  frame.id = `iframe--${id}`
  document.body.append(frame)
  const channel = fakeChannel()
  Object.assign(frame.contentWindow!, { __STORYBOOK_ADDONS_CHANNEL__: channel })
  return channel
}

describe("sendControlsToIframes", () => {
  beforeEach(() => document.body.replaceChildren())

  it.each([
    [UPDATE_STORY_ARGS, { storyId: "like--default", updatedArgs: { variant: "icon" } }],
    [RESET_STORY_ARGS, { storyId: "like--default", argNames: ["variant"] }],
  ])("passes %s to every copy of that story only, without emitting there", (event, payload) => {
    const page = fakeChannel()
    const like = addStory("like--default")
    const listed = addStory("like--default")
    const other = addStory("like--signed-out")
    const heard = vi.fn()
    const heardInList = vi.fn()
    const overheard = vi.fn()
    like.on(event, heard)
    listed.on(event, heardInList)
    other.on(event, overheard)

    sendControlsToIframes(page)
    page.emit(event, payload)

    expect(heard).toHaveBeenCalledExactlyOnceWith(payload)
    expect(heardInList).toHaveBeenCalledExactlyOnceWith(payload)
    expect(overheard).not.toHaveBeenCalled()
    expect(like.emit).not.toHaveBeenCalled()
  })

  it("leaves a story drawn on the page itself, or still loading, alone", () => {
    const page = fakeChannel()
    const loading = document.createElement("iframe")
    loading.id = "iframe--loading"
    document.body.append(loading)
    sendControlsToIframes(page)
    expect(() => {
      page.emit(UPDATE_STORY_ARGS, { storyId: "inline", updatedArgs: {} })
      page.emit(UPDATE_STORY_ARGS, { storyId: "loading", updatedArgs: {} })
    }).not.toThrow()
  })
})
