import { describe, expect, it } from "vitest"

import { MOST_MARKS } from "@/components/Account/cardDesign"

import { canUse, keysOf, parseDesign, withoutUnusable } from "../design"

const design = {
  paper: "cream-paper",
  trim: "gold-trim",
  corners: "leather-corners",
  perforation: "perforation-fine",
  marks: ["postmark", "gold-seal"],
  inks: { postmark: "red" as const },
}
const usable = {
  "cream-paper": { kind: "paper" as const },
  "gold-trim": { kind: "trim" as const },
  "leather-corners": { kind: "corners" as const },
  "perforation-fine": { kind: "perforation" as const },
  postmark: { kind: "mark" as const },
  "gold-seal": { kind: "mark" as const },
}

describe("parseDesign", () => {
  it("reads a design, and leaves out whatever else came with it", () => {
    expect(parseDesign({ ...design, wear: ["coffee"], pieces: {} })).toEqual(design)
    expect(parseDesign({ paper: "cream-paper", trim: null })).toEqual({
      paper: "cream-paper",
      marks: [],
      inks: {},
    })
  })

  it("keeps each mark once, and inks only for marks that are on the card", () => {
    expect(
      parseDesign({
        ...design,
        marks: ["postmark", "postmark"],
        inks: { postmark: "red", other: "blue" },
      }),
    ).toMatchObject({ marks: ["postmark"], inks: { postmark: "red" } })
  })

  it("reads what the card says about its reader", () => {
    const details = {
      photo: "green" as const,
      stats: ["longest", "articles", "streak"] as const,
      hiddenPins: ["1", "verified"],
    }
    expect(parseDesign({ ...design, ...details })).toEqual({ ...design, ...details })
    expect(parseDesign({ ...design, photo: null, stats: null, hiddenPins: null })).toEqual(design)
  })

  it.each([
    ["nothing", null],
    ["no paper", { marks: [] }],
    ["a key that isn't one", { paper: "url(//x)" }],
    ["a key that never ends", { paper: "a".repeat(81) }],
    ["a trim that isn't a key", { paper: "cream-paper", trim: 4 }],
    ["marks that aren't a list", { paper: "cream-paper", marks: "gold-seal" }],
    [
      "too many marks",
      {
        paper: "cream-paper",
        marks: Array.from({ length: MOST_MARKS + 1 }, (_, i) => `mark-${i}`),
      },
    ],
    ["inks that aren't a list", { paper: "cream-paper", inks: [] }],
    ["a photo color we don't have", { paper: "cream-paper", photo: "constructor" }],
    ["a total we don't count", { paper: "cream-paper", stats: ["constructor"] }],
    ["totals that aren't a list", { paper: "cream-paper", stats: "days" }],
    ["a total twice", { paper: "cream-paper", stats: ["days", "days"] }],
    ["too many totals", { paper: "cream-paper", stats: ["articles", "volumes", "days", "streak"] }],
    ["pins that aren't a list", { paper: "cream-paper", hiddenPins: "1" }],
    ["a pin that isn't a key", { paper: "cream-paper", hiddenPins: ["<b>"] }],
    ["pins that never end", { paper: "cream-paper", hiddenPins: Array(201).fill("1") }],
    ["an ink we don't have", { paper: "cream-paper", inks: { postmark: "constructor" } }],
  ])("refuses %s", (_, input) => {
    expect(parseDesign(input)).toBeNull()
  })
})

describe("the pieces of a design", () => {
  it("can all be used only when each is there, as the kind it's used as", () => {
    expect(keysOf(design)).toEqual(Object.keys(usable))
    expect(canUse(design, usable)).toBe(true)
    expect(canUse({ paper: "gold-seal" }, usable)).toBe(false)
    for (const key of keysOf(design)) {
      expect(canUse(design, { ...usable, [key]: undefined })).toBe(false)
    }
  })

  it("come off a saved card when they can't be used any more", () => {
    expect(withoutUnusable(design, usable)).toEqual(design)
    const more = { ...design, photo: "red" as const, stats: ["days" as const], hiddenPins: ["1"] }
    expect(withoutUnusable(more, usable)).toEqual(more)
    expect(
      withoutUnusable(design, { "cream-paper": { kind: "paper" }, "gold-seal": { kind: "mark" } }),
    ).toEqual({ paper: "cream-paper", marks: ["gold-seal"], inks: design.inks })
    expect(withoutUnusable(design, { ...usable, "cream-paper": undefined })).toBeNull()
  })
})
