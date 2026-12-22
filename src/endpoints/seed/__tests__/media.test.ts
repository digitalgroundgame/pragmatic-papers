import sharp from "sharp"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { Payload } from "payload"

import { createMediaFromURL, fetchFileByURL, placeholderFile } from "../media"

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
    const file = await fetchFileByURL("https://picsum.photos/seed/pp-wide/1920/400.jpg", {
      placeholder: true,
    })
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
    const file = await fetchFileByURL("https://example.com/f/fd/ITSBAD.png", { placeholder: true })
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
    const file = await fetchFileByURL("https://example.com/Speech.ogg/Speech.ogg.mp3", {
      placeholder: true,
    })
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
    await expect(
      fetchFileByURL("https://example.com/map.svg", { placeholder: true }),
    ).rejects.toThrow("Failed to fetch file from https://example.com/map.svg, status: 404")
  })

  it("throws when the download fails and no placeholder was asked for", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")))
    await expect(fetchFileByURL("https://example.com/photo.jpg")).rejects.toThrow("fetch failed")
  })
})

describe("createMediaFromURL()", () => {
  const fakePayload = () => {
    const create = vi.fn(({ data, file }: { data: object; file: { name: string } }) =>
      Promise.resolve({ id: 1, ...data, filename: file.name }),
    )
    const payload = { create, logger: { warn: vi.fn() } } as unknown as Payload
    return { payload, create }
  }
  const caption = { caption: null }

  it("retries a failed download, and uploads the real file once it arrives", async () => {
    vi.useFakeTimers()
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValue(ok("bytes"))
    vi.stubGlobal("fetch", fetch)
    const { payload, create } = fakePayload()
    const created = createMediaFromURL(payload, "https://example.com/photo.jpg", "Alt", caption, {
      placeholder: true,
    })
    await vi.runAllTimersAsync()
    await created
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]![0].file).toMatchObject({ size: 5 })
    vi.useRealTimers()
  })

  it("uploads a placeholder, with its data, only after the last download fails", async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"))
    vi.stubGlobal("fetch", fetch)
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const { payload, create } = fakePayload()
    const created = createMediaFromURL(payload, "https://example.com/photo.jpg", "Alt", caption, {
      placeholder: true,
    })
    await vi.runAllTimersAsync()
    await created
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0]![0].data).toEqual({ alt: "Alt", caption: null })
    vi.useRealTimers()
  })

  it("throws, and uploads nothing, when no placeholder was asked for", async () => {
    vi.useFakeTimers()
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")))
    const { payload, create } = fakePayload()
    const created = createMediaFromURL(payload, "https://example.com/photo.jpg", "Alt", caption)
    const failure = expect(created).rejects.toThrow("fetch failed")
    await vi.runAllTimersAsync()
    await failure
    expect(create).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it("drops the extra data on the last attempt when the upload itself kept failing", async () => {
    vi.useFakeTimers()
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Promise.resolve(ok("bytes"))),
    )
    const { payload, create } = fakePayload()
    create.mockRejectedValueOnce(new Error("drizzle")).mockRejectedValueOnce(new Error("drizzle"))
    const created = createMediaFromURL(payload, "https://example.com/photo.jpg", "Alt", caption)
    await vi.runAllTimersAsync()
    await created
    expect(create.mock.calls[2]![0].data).toEqual({ alt: "Alt" })
    vi.useRealTimers()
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
