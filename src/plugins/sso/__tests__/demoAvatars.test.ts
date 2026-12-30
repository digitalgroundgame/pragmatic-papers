import { readdir } from "node:fs/promises"

import sharp from "sharp"
import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import { createDemoAvatars, DEMO_AVATARS, DEMO_AVATARS_DIR, seedDemoAvatars } from "../demoAvatars"

function fakePayload() {
  const kv = new Map<string, unknown>()
  let id = 0
  const create = vi.fn(
    async ({ data }: { context?: object; data: object; file: { name: string; data: Buffer } }) => ({
      id: ++id,
      ...data,
    }),
  )
  const payload = {
    create,
    config: { sharp },
    kv: {
      has: async (key: string) => kv.has(key),
      set: async (key: string, value: unknown) => void kv.set(key, value),
    },
  } as unknown as Payload
  return { payload, create }
}

describe("DEMO_AVATARS", () => {
  it("lists every drawing in the folder", async () => {
    const drawings = (await readdir(DEMO_AVATARS_DIR)).filter((file) => file.endsWith(".svg"))
    expect(drawings.sort()).toEqual(DEMO_AVATARS.map((name) => `${name}.svg`).sort())
  })
})

describe("createDemoAvatars()", () => {
  it("uploads each drawing as a square PNG, so Media makes its sizes", async () => {
    const { payload, create } = fakePayload()
    const avatars = await createDemoAvatars(payload)

    expect(Object.keys(avatars)).toEqual([...DEMO_AVATARS])
    expect(avatars.owl.alt).toBe("Cartoon owl")
    for (const [{ file }] of create.mock.calls) {
      expect(await sharp(file.data).metadata()).toMatchObject({
        format: "png",
        width: 1024,
        height: 1024,
      })
    }
  })

  it("gives each upload its own context, which the storage plugin writes to", async () => {
    const { payload, create } = fakePayload()
    await createDemoAvatars(payload, { disableRevalidate: true })

    const contexts = create.mock.calls.map(([{ context }]) => context)
    expect(new Set(contexts).size).toBe(DEMO_AVATARS.length)
    expect(contexts[0]).toEqual({ disableRevalidate: true })
  })
})

describe("seedDemoAvatars()", () => {
  it("uploads them once per site, so ones an editor deletes stay deleted", async () => {
    const { payload, create } = fakePayload()

    await expect(seedDemoAvatars(payload)).resolves.toBe("created")
    await expect(seedDemoAvatars(payload)).resolves.toBe("seededBefore")
    expect(create).toHaveBeenCalledTimes(DEMO_AVATARS.length)
  })
})
