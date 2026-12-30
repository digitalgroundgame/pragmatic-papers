import type { Payload } from "payload"
import { describe, expect, it } from "vitest"

import {
  diffDocSource,
  dismissRepoChanges,
  readBaseline,
  type RepoBaseline,
  trackRepoChanges,
} from "../repoChanges"

const fakePayload = (store = new Map<string, unknown>()) =>
  ({
    kv: {
      get: async (key: string) => store.get(key) ?? null,
      set: async (key: string, value: unknown) => void store.set(key, value),
    },
  }) as unknown as Payload

const doc = (summary: string, body = "Intro.") =>
  `---\ntitle: Ticker\nsummary: ${summary}\n---\n\n${body}\n`

describe("diffDocSource", () => {
  it("writes the changed lines as hunks, with a few lines of context", () => {
    expect(diffDocSource(doc("Old."), doc("New."))).toBe(
      [
        "@@ -1,6 +1,6 @@",
        " ---",
        " title: Ticker",
        "-summary: Old.",
        "+summary: New.",
        " ---",
        " ",
        " Intro.",
      ].join("\n"),
    )
  })

  it("is empty when nothing changed", () => {
    expect(diffDocSource(doc("Same."), doc("Same."))).toBe("")
  })
})

describe("trackRepoChanges", () => {
  const since = new Date("2026-12-20T08:00:00Z")
  const later = new Date("2026-12-27T08:00:00Z")

  it("keeps the first copy it sees and reports nothing", async () => {
    const payload = fakePayload()
    expect(await trackRepoChanges(payload, "ticker", doc("A."))).toBe("baseline")
    expect(await readBaseline(payload, "ticker")).toEqual({ source: doc("A.") })
    expect(await trackRepoChanges(payload, "ticker", doc("A."))).toBe("same")
  })

  it("keeps one diff from the kept copy across releases, dated when it started", async () => {
    const payload = fakePayload()
    await trackRepoChanges(payload, "ticker", doc("A."))
    expect(await trackRepoChanges(payload, "ticker", doc("B."), since)).toBe("changed")
    expect(await trackRepoChanges(payload, "ticker", doc("C.", "More."), later)).toBe("changed")
    const baseline = (await readBaseline(payload, "ticker")) as RepoBaseline
    expect(baseline.source).toBe(doc("A."))
    expect(baseline.changes).toEqual({
      since: since.toISOString(),
      diff: diffDocSource(doc("A."), doc("C.", "More.")),
      source: doc("C.", "More."),
    })
  })

  it("leaves the changes as they are when the repo hasn't moved again", async () => {
    const payload = fakePayload()
    await trackRepoChanges(payload, "ticker", doc("A."))
    await trackRepoChanges(payload, "ticker", doc("B."), since)
    expect(await trackRepoChanges(payload, "ticker", doc("B."), later)).toBe("changed")
    expect((await readBaseline(payload, "ticker"))?.changes?.since).toBe(since.toISOString())
  })

  it("drops the changes when the repo goes back to the kept copy", async () => {
    const payload = fakePayload()
    await trackRepoChanges(payload, "ticker", doc("A."))
    await trackRepoChanges(payload, "ticker", doc("B."), since)
    expect(await trackRepoChanges(payload, "ticker", doc("A."))).toBe("same")
    expect(await readBaseline(payload, "ticker")).toEqual({ source: doc("A.") })
  })
})

describe("dismissRepoChanges", () => {
  it("moves the kept copy up to the repo's, so the next release diffs from there", async () => {
    const payload = fakePayload()
    await trackRepoChanges(payload, "ticker", doc("A."))
    await trackRepoChanges(payload, "ticker", doc("B."))
    const seen = diffDocSource(doc("A."), doc("B."))
    expect(await dismissRepoChanges(payload, "ticker", seen)).toBe("dismissed")
    expect(await readBaseline(payload, "ticker")).toEqual({ source: doc("B.") })
    expect(await trackRepoChanges(payload, "ticker", doc("B."))).toBe("same")
  })

  it("says so when there was nothing to dismiss", async () => {
    const payload = fakePayload()
    expect(await dismissRepoChanges(payload, "ticker", "")).toBe("none")
    await trackRepoChanges(payload, "ticker", doc("A."))
    expect(await dismissRepoChanges(payload, "ticker", "")).toBe("none")
  })

  it("moves nothing when a deploy changed the diff after the editor saw it", async () => {
    const payload = fakePayload()
    await trackRepoChanges(payload, "ticker", doc("A."))
    await trackRepoChanges(payload, "ticker", doc("B."))
    const seen = diffDocSource(doc("A."), doc("B."))
    await trackRepoChanges(payload, "ticker", doc("C."))
    expect(await dismissRepoChanges(payload, "ticker", seen)).toBe("stale")
    expect((await readBaseline(payload, "ticker"))?.source).toBe(doc("A."))
  })
})
