import type { Volume } from "@/payload-types"
import { describe, expect, it } from "vitest"

import { setDefaultSeoTitle } from "../seoTitle"

const run = (data: Partial<Volume>, originalDoc?: Partial<Volume>) =>
  setDefaultSeoTitle({ data, originalDoc } as never) as Partial<Volume>

describe("setDefaultSeoTitle", () => {
  it("fills an empty meta title with the volume's Roman numeral and title", () => {
    expect(run({ volumeNumber: 14, title: "Courts", meta: {} }).meta?.title).toBe(
      "Volume XIV: Courts | The Pragmatic Papers",
    )
  })

  it("fills it with the numeral alone when the title only repeats it", () => {
    expect(run({ volumeNumber: 14, title: "Volume XIV", meta: {} }).meta?.title).toBe(
      "Volume XIV | The Pragmatic Papers",
    )
  })

  it("keeps a meta title an editor wrote", () => {
    expect(run({ volumeNumber: 3, meta: { title: "Custom" } }).meta?.title).toBe("Custom")
  })

  it("updates a stored default when the volume is renamed", () => {
    const before = { volumeNumber: 57, title: "Working title" }
    const meta = { title: "Volume LVII: Working title | The Pragmatic Papers" }

    expect(
      run({ ...before, title: "The Real Headline", meta }, { ...before, meta }).meta?.title,
    ).toBe("Volume LVII: The Real Headline | The Pragmatic Papers")
  })

  it("updates a default the form still holds after autosave wrote a newer one", () => {
    // The form loaded the published default; the autosaved draft Payload hands the hook as
    // `originalDoc` has a half-typed title and the default written for it.
    const formMeta = { title: "Volume LVII: Working title | The Pragmatic Papers" }
    const draft = {
      volumeNumber: 57,
      title: "The Real Head",
      meta: { title: "Volume LVII: The Real Head | The Pragmatic Papers" },
    }

    expect(
      run({ volumeNumber: 57, title: "The Real Headline", meta: formMeta }, draft).meta?.title,
    ).toBe("Volume LVII: The Real Headline | The Pragmatic Papers")
  })

  it("replaces the old number-only default on save", () => {
    const before = { volumeNumber: 56, title: "Blue Tsunami" }
    const meta = { title: "Volume LVI | The Pragmatic Papers" }

    expect(run({ ...before, meta }, { ...before, meta }).meta?.title).toBe(
      "Volume LVI: Blue Tsunami | The Pragmatic Papers",
    )
  })

  it("keeps an SEO title an editor wrote through a rename", () => {
    const meta = { title: "Our big election issue" }

    expect(
      run({ volumeNumber: 57, title: "New", meta }, { volumeNumber: 57, title: "Old", meta }).meta
        ?.title,
    ).toBe("Our big election issue")
  })

  it("fills a special edition's, which has no number", () => {
    expect(
      run({
        volumeNumber: null,
        slug: "information-warfare",
        title: "Information Warfare",
        meta: {},
      }).meta?.title,
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })

  it("relabels a stored default when a volume becomes a special edition", () => {
    const meta = { title: "Volume XXVII: Information Warfare | The Pragmatic Papers" }
    const before = { volumeNumber: 27, slug: "27", title: "Information Warfare", meta }

    expect(
      run({ ...before, volumeNumber: null, slug: "information-warfare" }, before).meta?.title,
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })

  it("does nothing without a volume number or a meta group", () => {
    expect(run({ meta: {} }).meta?.title).toBeUndefined()
    expect(run({ volumeNumber: 3 }).meta).toBeUndefined()
  })
})
