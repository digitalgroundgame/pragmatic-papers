import sharp from "sharp"
import { afterEach, describe, expect, it, vi } from "vitest"

import { fetchFileByURL, placeholderFile } from "../media"

const ok = (body: string) => new Response(body, { status: 200 })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("fetchFileByURL()", () => {
  it("answers the downloaded file, named after the URL with its type", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok("bytes")))
    const file = await fetchFileByURL("https://example.com/a/photo.JPG")
    expect(file.name).toMatch(/^\d+-photo\.JPG$/)
    expect(file.mimetype).toBe("image/jpeg")
    expect(file.data.toString()).toBe("bytes")
    expect(file.size).toBe(5)
  })

  it("seeds a grey image of the size the URL asks for when the host can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")))
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const file = await fetchFileByURL("https://picsum.photos/seed/pp-wide/1920/400.jpg")
    expect(file.name).toMatch(/^\d+-400\.jpg$/)
    expect(file.mimetype).toBe("image/jpeg")
    expect(await sharp(file.data).metadata()).toMatchObject({
      format: "jpeg",
      width: 1920,
      height: 400,
    })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("seeding a placeholder"))
  })

  it("seeds a placeholder when the host answers with an error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })))
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const file = await fetchFileByURL("https://example.com/f/fd/ITSBAD.png")
    expect(file.name).toMatch(/^\d+-ITSBAD\.png$/)
    expect(await sharp(file.data).metadata()).toMatchObject({
      format: "png",
      width: 1200,
      height: 800,
    })
  })

  it("seeds two seconds of silence, as a WAV, in place of audio", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")))
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const file = await fetchFileByURL("https://example.com/Speech.ogg/Speech.ogg.mp3")
    expect(file.name).toMatch(/^\d+-Speech\.ogg\.wav$/)
    expect(file.mimetype).toBe("audio/wav")
    expect(file.data.subarray(0, 4).toString()).toBe("RIFF")
    expect(file.data.subarray(8, 12).toString()).toBe("WAVE")
    // The header's data size is what follows it, and its RIFF size is the rest of the file.
    expect(file.data.readUInt32LE(40)).toBe(file.data.length - 44)
    expect(file.data.readUInt32LE(4)).toBe(file.data.length - 8)
    expect(file.data.readUInt32LE(40) / file.data.readUInt32LE(28)).toBe(2)
  })

  it("throws the download's error for a type it can't stand in for", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })))
    await expect(fetchFileByURL("https://example.com/map.svg")).rejects.toThrow(
      "Failed to fetch file from https://example.com/map.svg, status: 404",
    )
  })
})

describe("placeholderFile()", () => {
  it.each(["webp", "gif", "jpeg"] as const)("makes a %s", async (format) => {
    const placeholder = await placeholderFile(`https://example.com/image.${format}`)
    expect(placeholder?.extension).toBe(format)
    expect((await sharp(placeholder!.data).metadata()).format).toBe(format)
  })

  it("answers nothing for a file with no known type", async () => {
    expect(await placeholderFile("https://example.com/file")).toBeUndefined()
    expect(await placeholderFile("https://example.com/doc.pdf")).toBeUndefined()
  })
})
