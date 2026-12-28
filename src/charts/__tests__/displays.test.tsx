import { render } from "@testing-library/react"
import { globSync } from "node:fs"
import path from "node:path"
import { json } from "payload/shared"
import { createElement, type ComponentType } from "react"
import { describe, expect, it } from "vitest"

import { choroplethExample, choroplethSchema } from "../choropleth/data"
import type { DisplaySchema } from "../display"
import { DISPLAYS } from "../displays"

/** True, or what's wrong, from the check a Payload JSON field runs when it's saved. */
const check = (schema: DisplaySchema, value: unknown): unknown =>
  json(
    value as never,
    {
      jsonSchema: { uri: "a://display.json", fileMatch: ["a://display.json"], schema },
      req: { t: (key: string) => key },
    } as never,
  )

describe("the display registry", () => {
  it("lists every display once", async () => {
    const files = globSync("*/display.ts", { cwd: path.resolve(import.meta.dirname, "..") })
    expect(files.length).toBeGreaterThan(0)
    expect(DISPLAYS).toHaveLength(files.length)
    expect(new Set(DISPLAYS.map(({ id }) => id)).size).toBe(DISPLAYS.length)
    for (const file of files) {
      const declared = Object.values(await import(`../${path.dirname(file)}/display.ts`))
      expect(DISPLAYS).toEqual(expect.arrayContaining(declared))
    }
  })

  describe.each(DISPLAYS.map((display) => [display.id, display] as const))("%s", (_id, display) => {
    it("has an example its schema accepts", () => {
      expect(check(display.schema, display.example)).toBe(true)
    })

    it("draws its example on the page and as a picture", async () => {
      const Component = (await display.load()) as ComponentType<{ data: unknown }>
      const { container } = render(createElement(Component, { data: display.example }))
      expect(container).not.toBeEmptyDOMElement()
      expect(display.picture(display.example as never)).toMatch(/^<svg xmlns=/)
    })
  })
})

describe("the choropleth's schema", () => {
  const map = choroplethExample.maps[0]!

  it.each([
    ["no maps", { ...choroplethExample, maps: [] }, /maps/],
    ["a map without its SVG", { maps: [{ ...map, svg: undefined }] }, /svg/],
    ["a misspelled field", { ...choroplethExample, colourScale: "perRegion" }, /additional/],
    ["an unknown color scale", { ...choroplethExample, colorScale: "rainbow" }, /colorScale/],
    [
      "a value written as text",
      { maps: [{ ...map, regions: [{ regionId: "D-1", value: "12" }] }] },
      /value/,
    ],
  ])("refuses %s, saying where", (_label, value, message) => {
    // As JSON, the way it's submitted.
    expect(check(choroplethSchema, JSON.parse(JSON.stringify(value)))).toMatch(message)
  })
})
