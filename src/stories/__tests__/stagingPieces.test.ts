import { afterEach, expect, it, vi } from "vitest"

import { getStagingPieces } from "../stagingPieces"

const answer = (response: Response | Error) => {
  const fetch = vi.fn(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

afterEach(() => vi.unstubAllGlobals())

it("reads staging's pieces, with pictures that load from there", async () => {
  const fetch = answer(
    Response.json({
      docs: [
        {
          key: "gold-seal",
          name: "Gold seal",
          kind: "mark",
          finish: "foil",
          size: 124,
          url: "/api/card-pieces/file/gold-seal-1a2b.webp",
          width: 280,
          height: 280,
        },
        { key: "no-picture", name: "No picture", kind: "mark", url: null },
      ],
    }),
  )
  expect(await getStagingPieces()).toEqual({
    "gold-seal": {
      name: "Gold seal",
      kind: "mark",
      finish: "foil",
      size: 124,
      image: {
        src: "https://staging.pragmaticpapers.com/api/card-pieces/file/gold-seal-1a2b.webp",
        width: 280,
        height: 280,
      },
    },
  })
  expect(fetch).toHaveBeenCalledWith(
    expect.stringMatching(/^https:\/\/staging\.pragmaticpapers\.com\/api\/card-pieces\?/),
    expect.anything(),
  )
})

it.each([
  ["it can't be reached", new TypeError("Failed to fetch")],
  ["it's down", new Response(null, { status: 503 })],
  ["it doesn't answer with JSON", new Response("<html>")],
  ["nothing is published", Response.json({ docs: [] })],
])("has nothing when %s", async (_, response) => {
  answer(response)
  expect(await getStagingPieces()).toBeNull()
})
