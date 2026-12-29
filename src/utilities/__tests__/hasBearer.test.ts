import { describe, expect, it } from "vitest"

import { hasBearer } from "../hasBearer"

const sent = (authorization?: string) => ({
  headers: new Headers(authorization === undefined ? {} : { authorization }),
})

describe("hasBearer", () => {
  it("takes only the secret, sent as a bearer token", () => {
    expect(hasBearer(sent("Bearer right"), "right")).toBe(true)
    for (const header of [undefined, "right", "Bearer wrong", "Bearer right2", "JWT right"])
      expect(hasBearer(sent(header), "right")).toBe(false)
  })

  it("takes nothing while there's no secret, or no request behind the call", () => {
    for (const secret of [undefined, ""]) expect(hasBearer(sent("Bearer "), secret)).toBe(false)
    expect(hasBearer({}, "right")).toBe(false)
  })
})
