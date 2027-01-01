import type { Volume } from "@/payload-types"
import { describe, expect, it } from "vitest"

import { setDefaultSeoTitle } from "../seoTitle"

const run = async (
  data: Partial<Volume>,
  originalDoc?: Partial<Volume>,
  siteName = "The Pragmatic Papers",
) =>
  (await setDefaultSeoTitle({
    data,
    originalDoc,
    req: { payload: { findGlobal: async () => ({ general: { siteName } }) } },
  } as never)) as Partial<Volume>

describe("setDefaultSeoTitle", () => {
  it("fills an empty meta title with the volume's Roman numeral and title", async () => {
    expect((await run({ volumeNumber: 14, title: "Courts", meta: {} })).meta?.title).toBe(
      "Volume XIV: Courts | The Pragmatic Papers",
    )
  })

  it("fills it with the numeral alone when the title only repeats it", async () => {
    expect((await run({ volumeNumber: 14, title: "Volume XIV", meta: {} })).meta?.title).toBe(
      "Volume XIV | The Pragmatic Papers",
    )
  })

  it("keeps a meta title an editor wrote", async () => {
    expect((await run({ volumeNumber: 3, meta: { title: "Custom" } })).meta?.title).toBe("Custom")
  })

  it("updates a stored default when the volume is renamed", async () => {
    const before = { volumeNumber: 57, title: "Working title" }
    const meta = { title: "Volume LVII: Working title | The Pragmatic Papers" }

    expect(
      (await run({ ...before, title: "The Real Headline", meta }, { ...before, meta })).meta?.title,
    ).toBe("Volume LVII: The Real Headline | The Pragmatic Papers")
  })

  it("updates a default the form still holds after autosave wrote a newer one", async () => {
    // The form loaded the published default; the autosaved draft Payload hands the hook as
    // `originalDoc` has a half-typed title and the default written for it.
    const formMeta = { title: "Volume LVII: Working title | The Pragmatic Papers" }
    const draft = {
      volumeNumber: 57,
      title: "The Real Head",
      meta: { title: "Volume LVII: The Real Head | The Pragmatic Papers" },
    }

    expect(
      (await run({ volumeNumber: 57, title: "The Real Headline", meta: formMeta }, draft)).meta
        ?.title,
    ).toBe("Volume LVII: The Real Headline | The Pragmatic Papers")
  })

  it("replaces the old number-only default on save", async () => {
    const before = { volumeNumber: 56, title: "Blue Tsunami" }
    const meta = { title: "Volume LVI | The Pragmatic Papers" }

    expect((await run({ ...before, meta }, { ...before, meta })).meta?.title).toBe(
      "Volume LVI: Blue Tsunami | The Pragmatic Papers",
    )
  })

  it("keeps an SEO title an editor wrote through a rename", async () => {
    const meta = { title: "Our big election issue" }

    expect(
      (
        await run(
          { volumeNumber: 57, title: "New", meta },
          { volumeNumber: 57, title: "Old", meta },
        )
      ).meta?.title,
    ).toBe("Our big election issue")
  })

  it("fills a special edition's, which has no number", async () => {
    expect(
      (
        await run({
          volumeNumber: null,
          slug: "information-warfare",
          title: "Information Warfare",
          meta: {},
        })
      ).meta?.title,
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })

  it("relabels a stored default when a volume becomes a special edition", async () => {
    const meta = { title: "Volume XXVII: Information Warfare | The Pragmatic Papers" }
    const before = { volumeNumber: 27, slug: "27", title: "Information Warfare", meta }

    expect(
      (await run({ ...before, volumeNumber: null, slug: "information-warfare" }, before)).meta
        ?.title,
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })

  it("does nothing without a volume number or a meta group", async () => {
    expect((await run({ meta: {} })).meta?.title).toBeUndefined()
    expect((await run({ volumeNumber: 3 })).meta).toBeUndefined()
  })

  it("names the site as Settings does, over a default saved before the rename", async () => {
    const volume = { volumeNumber: 56, title: "Blue Tsunami" }
    const meta = { title: "Volume LVI: Blue Tsunami | The Pragmatic Papers" }

    for (const saved of [{}, meta]) {
      const { meta: written } = await run(
        { ...volume, meta: saved },
        volume,
        "The Daily Pragmatist",
      )
      expect(written?.title).toBe("Volume LVI: Blue Tsunami | The Daily Pragmatist")
    }
  })
})
