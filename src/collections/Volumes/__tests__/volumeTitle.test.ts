import { describe, expect, it } from "vitest"

import {
  defaultVolumeMetaTitle,
  isSpecialEdition,
  volumeMetaTitle,
  volumeShortLabel,
  volumeTitles,
} from "../volumeTitle"

describe("volumeTitles", () => {
  it("puts the number in the label and keeps a headline as the title", () => {
    expect(volumeTitles({ volumeNumber: 56, title: "The Aftermath of a Blue Tsunami" })).toEqual({
      label: "Volume LVI",
      title: "The Aftermath of a Blue Tsunami",
      full: "Volume LVI: The Aftermath of a Blue Tsunami",
    })
  })

  it("keeps a list of the issue's stories as written", () => {
    const title = "Ukraine • Trump's Executive Orders • Tariffs"
    expect(volumeTitles({ volumeNumber: 1, title }).title).toBe(title)
  })

  it.each([
    ["Volume LV: 8 days after the Election"],
    ["volume lv - 8 days after the Election"],
    ["Volume 55 — 8 days after the Election"],
    ["Vol. LV | 8 days after the Election"],
    ["  Volume LV:   8 days after the Election  "],
  ])("drops a leading number the title repeats: %s", (title) => {
    expect(volumeTitles({ volumeNumber: 55, title }).title).toBe("8 days after the Election")
  })

  it("leaves a title that starts with another volume's number", () => {
    expect(volumeTitles({ volumeNumber: 5, title: "Volume LV revisited" }).title).toBe(
      "Volume LV revisited",
    )
  })

  it("doesn't take a word that only starts like the numeral", () => {
    expect(volumeTitles({ volumeNumber: 4, title: "Volume IVory towers" }).title).toBe(
      "Volume IVory towers",
    )
  })

  it.each([[""], [undefined], ["Volume III"], ["Volume 3:"]])(
    "has no title when nothing is left of %j",
    (title) => {
      expect(volumeTitles({ volumeNumber: 3, title })).toEqual({
        label: "Volume III",
        title: null,
        full: "Volume III",
      })
    },
  )
})

describe("volumeMetaTitle", () => {
  const volume = { volumeNumber: 56, title: "The Aftermath of a Blue Tsunami" }

  it("gives an unset SEO title the volume's title", () => {
    expect(volumeMetaTitle({ ...volume, meta: {} }, "The Pragmatic Papers")).toBe(
      "Volume LVI: The Aftermath of a Blue Tsunami | The Pragmatic Papers",
    )
    expect(defaultVolumeMetaTitle(volume, "The Pragmatic Papers")).toBe(
      volumeMetaTitle(volume, "The Pragmatic Papers"),
    )
  })

  it("reads the old default as unset", () => {
    expect(
      volumeMetaTitle(
        { ...volume, meta: { title: "Volume LVI | The Pragmatic Papers" } },
        "The Pragmatic Papers",
      ),
    ).toBe("Volume LVI: The Aftermath of a Blue Tsunami | The Pragmatic Papers")
  })

  it("keeps an SEO title an editor wrote", () => {
    expect(
      volumeMetaTitle({ ...volume, meta: { title: "Blue Tsunami" } }, "The Pragmatic Papers"),
    ).toBe("Blue Tsunami")
  })

  it("replaces a default written for an earlier title", () => {
    expect(
      volumeMetaTitle(
        {
          ...volume,
          meta: { title: "Volume LVI: Working title | The Pragmatic Papers" },
        },
        "The Pragmatic Papers",
      ),
    ).toBe(volumeMetaTitle({ ...volume, meta: {} }, "The Pragmatic Papers"))
  })

  it("keeps an editor's title that names another volume", () => {
    const title = "Volume LV: Looking back | The Pragmatic Papers"
    expect(volumeMetaTitle({ ...volume, meta: { title } }, "The Pragmatic Papers")).toBe(title)
  })

  it("falls back to the number when there's no title", () => {
    expect(volumeMetaTitle({ volumeNumber: 3, title: "Volume III" }, "The Pragmatic Papers")).toBe(
      "Volume III | The Pragmatic Papers",
    )
  })
})

describe("volumeMetaTitle on a renamed site", () => {
  const volume = { volumeNumber: 56, title: "Blue Tsunami" }
  const under = (title: string) =>
    volumeMetaTitle({ ...volume, meta: { title } }, "The Daily Pragmatist")

  it.each([
    [
      "Volume LVI: Old title | The Pragmatic Papers",
      "Volume LVI: Blue Tsunami | The Daily Pragmatist",
    ],
    [
      "Volume LVI: Old title | The Daily Pragmatist",
      "Volume LVI: Blue Tsunami | The Daily Pragmatist",
    ],
    ["Our election issue | The Pragmatic Papers", "Our election issue | The Daily Pragmatist"],
    ["Our election issue", "Our election issue"],
  ])("%s", (stored, expected) => {
    expect(under(stored)).toBe(expected)
  })
})

describe("isSpecialEdition", () => {
  it.each([
    ["information-warfare", true],
    ["56", false],
    ["999", false],
    ["", false],
    [null, false],
  ])("%s", (slug, expected) => {
    expect(isSpecialEdition(slug)).toBe(expected)
  })
})

describe("special editions", () => {
  it("are labelled Special Edition whatever their number", () => {
    expect(
      volumeTitles({ volumeNumber: 26, slug: "information-warfare", title: "Information Warfare" }),
    ).toEqual({
      label: "Special Edition",
      title: "Information Warfare",
      full: "Special Edition: Information Warfare",
    })
  })

  it("drop a leading Special Edition from the title", () => {
    expect(
      volumeTitles({
        volumeNumber: 26,
        slug: "information-warfare",
        title: "Pragmatic Papers Special Edition - Information Warfare",
      }).title,
    ).toBe("Information Warfare")
  })

  it("keep a number in the title, since it isn't theirs", () => {
    expect(volumeTitles({ volumeNumber: 26, slug: "volume-26", title: "Volume XXVI" }).title).toBe(
      "Volume XXVI",
    )
  })

  it("use the label alone when nothing else is left", () => {
    expect(volumeTitles({ slug: "special-edition", title: "Special Edition" })).toEqual({
      label: "Special Edition",
      title: null,
      full: "Special Edition",
    })
  })

  it("get Special Edition in their SEO title", () => {
    expect(
      defaultVolumeMetaTitle(
        {
          volumeNumber: 26,
          slug: "information-warfare",
          title: "Information Warfare",
        },
        "The Pragmatic Papers",
      ),
    ).toBe("Special Edition: Information Warfare | The Pragmatic Papers")
  })
})

describe("volumeShortLabel", () => {
  it("names a numbered volume by its number", () => {
    expect(volumeShortLabel({ volumeNumber: 56, slug: "56" })).toBe("Volume 56")
  })

  it("names a special edition, which has no number", () => {
    expect(volumeShortLabel({ volumeNumber: null, slug: "information-warfare" })).toBe(
      "Special Edition",
    )
  })
})
