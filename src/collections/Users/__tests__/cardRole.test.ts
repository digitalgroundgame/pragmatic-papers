import { describe, expect, it } from "vitest"

import { cardRole, cardRolesFor } from "../cardRole"

describe("cardRolesFor", () => {
  it("offers someone's own roles, most senior first", () => {
    expect(cardRolesFor({ roles: ["member", "narrator", "writer", "admin"] })).toEqual([
      "admin",
      "writer",
      "narrator",
    ])
  })

  it("offers nothing to someone with one staff role, or none", () => {
    expect(cardRolesFor({ roles: ["member", "writer"] })).toEqual([])
    expect(cardRolesFor({ roles: ["member"] })).toEqual([])
    expect(cardRolesFor({})).toEqual([])
  })
})

describe("cardRole", () => {
  const roles = ["narrator", "writer", "editor"]

  it("is the most senior role until one is picked", () => {
    expect(cardRole({ roles })).toBe("Editor")
    expect(cardRole({ roles, cardRole: "narrator" })).toBe("Narrator")
  })

  it("goes back to the most senior when the picked role is taken away", () => {
    expect(cardRole({ roles: ["editor", "writer"], cardRole: "narrator" })).toBe("Editor")
    expect(cardRole({ roles: ["member"], cardRole: "narrator" })).toBeNull()
  })
})
