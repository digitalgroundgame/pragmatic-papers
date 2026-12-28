import type { Field, PayloadRequest } from "payload"
import { describe, expect, it } from "vitest"

import { CardPieces, validateHexColor, validateKey } from ".."

type Named = Field & {
  name: string
  admin?: { condition?: (data: unknown) => boolean }
  validate?: (value: unknown, args: { data: unknown }) => true | string
}

const fields = CardPieces.fields.flatMap((field) =>
  field.type === "row" ? field.fields : [field],
) as Named[]
const field = (name: string) => fields.find((candidate) => candidate.name === name)!

const shownFor = (kind: string) =>
  fields.filter(({ admin }) => admin?.condition?.({ kind })).map(({ name }) => name)

const allows = (operation: "create" | "update" | "delete" | "read", role?: string) =>
  CardPieces.access![operation]!({
    req: { user: role ? { roles: [role] } : null } as unknown as PayloadRequest,
  } as never)

describe("card pieces", () => {
  it("shows each kind of piece only its own settings", () => {
    expect(shownFor("paper")).toEqual([
      "tone",
      "tileSize",
      "textColor",
      "mutedColor",
      "porous",
      "punched",
    ])
    expect(shownFor("trim")).toEqual(["totalsColor", "paleBrightness", "paleSaturation"])
    expect(shownFor("corners")).toEqual([])
    expect(shownFor("perforation")).toEqual([])
    expect(shownFor("mark")).toEqual(["finish", "size", "tilt", "paleBrightness", "paleSaturation"])
    expect(shownFor("wear")).toEqual([
      "layer",
      "tallPicture",
      "edge",
      "tallEdge",
      "perforation",
      "tallPerforation",
      "wearsWithCorners",
    ])
    expect(shownFor("part")).toEqual([])
  })

  it.each([
    ["tone", "paper", "light"],
    ["finish", "mark", "ink"],
    ["size", "mark", 124],
    ["tallPicture", "wear", 3],
    ["layer", "wear", 1],
  ])("requires %s on a %s and on nothing else", (name, kind, value) => {
    const { validate } = field(name)
    expect(validate!(undefined, { data: { kind } })).toEqual(expect.any(String))
    expect(validate!(value, { data: { kind } })).toBe(true)
    expect(validate!(undefined, { data: { kind: "trim" } })).toBe(true)
  })

  it.each([
    ["edge", "tallEdge"],
    ["tallEdge", "edge"],
    ["perforation", "tallPerforation"],
    ["tallPerforation", "perforation"],
  ])("requires %s only beside %s", (name, other) => {
    const { validate } = field(name)
    expect(validate!(undefined, { data: { kind: "wear" } })).toBe(true)
    expect(validate!(undefined, { data: { kind: "wear", [other]: 3 } })).toMatch(/both shapes/)
    expect(validate!(4, { data: { kind: "wear", [other]: 3 } })).toBe(true)
  })

  it("keeps postage, which wear runs over, apart from what is stuck on top of it", () => {
    const { options } = field("finish") as unknown as { options: { value: string }[] }
    expect(options.map(({ value }) => value)).toEqual(
      expect.arrayContaining(["ink", "foil", "embossed", "postage", "stuck", "wax"]),
    )
  })

  it("takes a paper that covers the card instead of repeating", () => {
    const { validate } = field("tileSize")
    expect(validate!(undefined, { data: { kind: "paper" } })).toBe(true)
    expect(validate!(0, { data: { kind: "paper" } })).toMatch(/from 1 to 2000/)
  })

  it.each([0, 2001])("rejects a height of %d pixels", (size) => {
    expect(field("size").validate!(size, { data: { kind: "mark" } })).toMatch(/from 1 to 2000/)
  })

  it("takes only hex colors, which can't carry other styles", () => {
    expect(validateHexColor("#1F1c18")).toBe(true)
    expect(validateHexColor("")).toBe(true)
    expect(validateHexColor(null)).toBe(true)
    for (const color of ["red", "#fff", "#1f1c18; background: url(//x)"]) {
      expect(validateHexColor(color)).toMatch(/hex color/)
    }
  })

  it("takes only keys that are safe in a file name", () => {
    expect(validateKey("wax-seal-2")).toBe(true)
    for (const key of ["", null, "Gold-seal", "gold seal", "-gold", "gold--seal", "../gold"]) {
      expect(validateKey(key)).toMatch(/lowercase/)
    }
  })

  it("lets editors add and change pieces, and only admins delete them", () => {
    expect(allows("read")).toBe(true)
    for (const operation of ["create", "update"] as const) {
      expect(allows(operation, "editor")).toBe(true)
      expect(allows(operation, "writer")).toBe(false)
      expect(allows(operation, "member")).toBe(false)
    }
    expect(allows("delete", "editor")).toBe(false)
    expect(allows("delete", "admin")).toBe(true)
  })

  it("takes no SVG, which could carry a script", () => {
    expect(CardPieces.upload).toMatchObject({ mimeTypes: ["image/webp", "image/png"] })
  })
})
