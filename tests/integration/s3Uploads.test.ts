import { randomUUID } from "node:crypto"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { createLocalReq, handleEndpoints, type Payload, type UIFieldServerProps } from "payload"
import { uploadRequiresServerValidation } from "payload/shared"
import type { ComponentProps, ReactElement } from "react"
import sharp from "sharp"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

import type { SuggestionsPanel } from "@/collections/Suggestions/components/SuggestionsPanel"
import type { CardPiece, MapAsset, Media, User } from "@/payload-types"

import { startBucket, type TestBucket } from "./helpers/bucket"

// Production keeps uploads in S3, and the browser sends them there itself. Everywhere else
// they're on disk, so this is the only place that path runs before a release. Nothing here may
// import the Payload config at the top: it reads the storage settings `startBucket` makes.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock("@/collections/Suggestions/components/SuggestionsPanel", () => ({
  SuggestionsPanel: () => null,
}))

let bucket: TestBucket
let payload: Payload
let admin: User
let narrator: User
let token: string

beforeAll(async () => {
  bucket = await startBucket()
  const { createUser, getPayload } = await import("./helpers/testUsers")
  payload = await getPayload()
  admin = await createUser("admin")
  narrator = await createUser("narrator")
  const login = await payload.login({
    collection: "users",
    data: { email: admin.email, password: "test-password" },
  })
  token = login.token!
}, 60_000)

afterAll(async () => {
  await bucket?.stop()
  vi.unstubAllEnvs()
})

type UploadCollection = "media" | "map-assets" | "card-pieces"

async function api<T>(route: string, method: string, body?: FormData | string): Promise<T> {
  const response = await handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost:8000/api${route}`, {
      method,
      headers: { Authorization: `JWT ${token}` },
      body,
    }),
  })
  const json = (await response.json()) as T
  expect(response.ok, JSON.stringify(json)).toBe(true)
  return json
}

/**
 * Sends the bucket a file through a signed URL, as `S3ClientUploadHandler` does, and answers
 * the form field that names it.
 */
async function sendToBucket(collection: UploadCollection, file: File): Promise<string> {
  const { clientUploadContext, filename, headers, url } = await api<{
    clientUploadContext: { prefix: string; signedReceipt: string }
    filename: string
    headers: Record<string, string>
    url: string
  }>(
    "/storage-s3-generate-signed-url",
    "POST",
    JSON.stringify({
      collectionSlug: collection,
      filename: file.name,
      filesize: file.size,
      mimeType: file.type,
    }),
  )
  const sent = await fetch(url, { method: "PUT", headers, body: file })
  expect(sent.status).toBe(200)
  const { prefix, signedReceipt } = clientUploadContext
  return JSON.stringify({
    clientUploadContext: { prefix, signedReceipt },
    collectionSlug: collection,
    filename,
    mimeType: file.type,
    size: file.size,
  })
}

/**
 * Saves a document with a file as the admin's `Form` does: the file goes straight to the
 * bucket, except a type Payload has to check first (SVG), which goes through the server.
 */
async function saveFromBrowser<T>(
  collection: UploadCollection,
  file: File,
  data: Record<string, unknown>,
  id?: number,
): Promise<T> {
  const throughServer = uploadRequiresServerValidation({ filename: file.name, mimeType: file.type })
  const form = new FormData()
  form.set("_payload", JSON.stringify(data))
  form.set("file", throughServer ? file : await sendToBucket(collection, file))
  const saved = await api<{ doc: T }>(
    `/${collection}${id === undefined ? "" : `/${id}`}`,
    id === undefined ? "POST" : "PATCH",
    form,
  )
  return saved.doc
}

async function photo(color: string, name = `photo-${randomUUID()}.jpg`): Promise<File> {
  const bytes = await sharp({ create: { width: 40, height: 20, channels: 3, background: color } })
    .jpeg()
    .toBuffer()
  return new File([new Uint8Array(bytes)], name, { type: "image/jpeg" })
}

/** The smallest WAV Payload reads as audio: a header and no samples. */
function wav(): Uint8Array<ArrayBuffer> {
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36, 4)
  header.write("WAVEfmt ", 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(8000, 24)
  header.writeUInt32LE(8000, 28)
  header.writeUInt16LE(1, 32)
  header.writeUInt16LE(8, 34)
  header.write("data", 36)
  return new Uint8Array(header)
}

const svg = (id: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><path id="${id}" d="M0 0h1v1z"/></svg>`
const map = (id: string) =>
  new File([svg(id)], `map-${randomUUID()}.svg`, { type: "image/svg+xml" })

/** The URL of an image and of each of its sizes. */
const urlsOf = (media: Media): string[] =>
  [media.url, ...Object.values(media.sizes ?? {}).map((size) => size?.url)].filter(
    (url): url is string => Boolean(url),
  )

const statusOf = async (url: string) => (await fetch(url)).status

/** Every stored URL answers, with the type of file its name says it is. */
async function expectToLoad(media: Media): Promise<void> {
  const urls = urlsOf(media)
  expect(urls).toHaveLength(8)
  for (const url of urls) {
    const response = await fetch(url)
    expect(response.status, url).toBe(200)
    const { format } = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
    expect(format, url).toBe(url.endsWith(".webp") ? "webp" : "jpeg")
  }
}

describe("images in S3", () => {
  it("stores an image uploaded from the browser under the URLs it's given", async () => {
    const media = await saveFromBrowser<Media>("media", await photo("red"), { alt: "Red" })
    expect(media.filename).toMatch(/\.webp$/)
    expect(media.blurDataURL).toMatch(/^data:image\//)
    await expectToLoad(media)
  })

  it("stores an image the server uploads", async () => {
    const file = await photo("green")
    const media = await payload.create({
      collection: "media",
      context: { disableRevalidate: true },
      data: { alt: "Green" } as Media,
      file: {
        data: Buffer.from(await file.arrayBuffer()),
        mimetype: file.type,
        name: file.name,
        size: file.size,
      },
    })
    await expectToLoad(media)
  })

  it("gives a user their profile picture's working URL", async () => {
    const media = await saveFromBrowser<Media>("media", await photo("red"), { alt: "Me" })
    const { avatarUrl } = await payload.update({
      collection: "users",
      id: narrator.id,
      data: { profileImage: media.id },
      context: { disableRevalidate: true },
    })
    expect(avatarUrl).toContain(media.sizes!.square!.url!)
    expect(await statusOf(avatarUrl!)).toBe(200)
  })

  it("shows a suggestion's people by their profile picture when their saved URL is broken", async () => {
    const { SuggestionsField } =
      await import("@/collections/Suggestions/components/SuggestionsField")
    const { createArticle } = await import("./helpers/content")
    const media = await saveFromBrowser<Media>("media", await photo("red"), { alt: "Me" })
    await payload.update({
      collection: "users",
      id: admin.id,
      data: { profileImage: media.id },
      context: { disableRevalidate: true },
    })
    // Past the hook that would work it out from the picture.
    await payload.db.updateOne({
      collection: "users",
      id: admin.id,
      data: { avatarUrl: "https://bucket.test/gone.webp" },
    })
    await payload.updateGlobal({
      slug: "site-settings",
      context: { disableRevalidate: true },
      data: { experiments: { suggestions: true } },
    })
    const article = await createArticle({ authors: [narrator.id] })
    const user = { ...admin, collection: "users" as const }
    await payload.create({
      collection: "suggestions",
      data: { article: article.id, reasons: ["hero"], status: "open", waitingOn: "writers" },
      overrideAccess: false,
      user,
    })

    const field = (await SuggestionsField({
      id: article.id,
      data: {},
      req: await createLocalReq({ user }, payload),
    } as unknown as UIFieldServerProps)) as ReactElement<
      ComponentProps<typeof SuggestionsPanel>
    > | null

    const { viewer, initialSuggestions } = field!.props
    for (const person of [viewer, initialSuggestions[0]!.suggestedBy]) {
      expect(person?.avatars[0]).toContain(media.sizes!.square!.url!)
      expect(await statusOf(person!.avatars[0]!)).toBe(200)
    }
  })

  it("replaces the file of an image that's someone's profile picture", async () => {
    const before = await saveFromBrowser<Media>("media", await photo("red"), { alt: "Me" })
    await payload.update({
      collection: "users",
      id: admin.id,
      data: { profileImage: before.id },
      context: { disableRevalidate: true },
    })

    const after = await saveFromBrowser<Media>("media", await photo("blue"), {}, before.id)

    expect(after.id).toBe(before.id)
    await expectToLoad(after)
    for (const url of urlsOf(before)) expect(await statusOf(url), url).toBe(404)
    const user = await payload.findByID({ collection: "users", id: admin.id, depth: 0 })
    expect(user.avatarUrl).toContain(after.sizes!.square!.filename!)
  })

  it("replaces the file of a narration", async () => {
    const audio = (name: string) =>
      new File([wav()], `${name}-${randomUUID()}.wav`, { type: "audio/wav" })
    const data = { alt: "", narrator: narrator.id }
    const before = await saveFromBrowser<Media>("media", audio("first"), data)
    const after = await saveFromBrowser<Media>("media", audio("second"), data, before.id)
    expect(await statusOf(after.url!)).toBe(200)
    expect(await statusOf(before.url!)).toBe(404)
  })

  it("deletes an image's files with it", async () => {
    const media = await saveFromBrowser<Media>("media", await photo("red"), { alt: "Gone" })
    await expectToLoad(media)
    await payload.delete({
      collection: "media",
      id: media.id,
      context: { disableRevalidate: true },
    })
    for (const url of urlsOf(media)) expect(await statusOf(url), url).toBe(404)
  })

  it("uploads every picture of a help doc synced on deploy", async () => {
    const { syncRepoDocs } = await import("@/plugins/docs/syncRepoDocs")
    const dir = await mkdtemp(path.join(tmpdir(), "s3-docs-"))
    try {
      const names = ["one", "two", "three"]
      await mkdir(path.join(dir, "s3-docs"))
      for (const [i, name] of names.entries()) {
        const image = await photo(["red", "green", "blue"][i]!)
        await writeFile(path.join(dir, `${name}.jpg`), Buffer.from(await image.arrayBuffer()))
      }
      await writeFile(
        path.join(dir, "s3-docs.md"),
        "---\ntitle: S3 docs\nsummary: Pictures.\npublishedAt: 2026-10-25\n---\n\n" +
          names.map((name) => `![${name}](${name}.jpg)`).join("\n\n") +
          "\n",
      )
      expect((await syncRepoDocs(payload, { dir, localSeed: true })).created).toEqual(["s3-docs"])
      const { docs } = await payload.find({
        collection: "media",
        where: { alt: { in: names } },
        depth: 0,
      })
      expect(docs).toHaveLength(names.length)
      for (const media of docs) await expectToLoad(media)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe("maps in S3", () => {
  const mapData = { label: "Test map", source: { url: "https://example.com", label: "Example" } }

  it("keeps the shapes of a map uploaded from the browser, through a replacement", async () => {
    const before = await saveFromBrowser<MapAsset>("map-assets", map("first"), mapData)
    expect(before.svgContent).toBe(svg("first"))
    expect(await (await fetch(before.url!)).text()).toBe(svg("first"))
    expect(bucket.keys().filter((key) => key.startsWith("map-assets/"))).toHaveLength(1)

    const after = await saveFromBrowser<MapAsset>("map-assets", map("second"), {}, before.id)
    expect(after.svgContent).toBe(svg("second"))
    expect(await (await fetch(after.url!)).text()).toBe(svg("second"))
    expect(await statusOf(before.url!)).toBe(404)
  })

  it("deletes a map's file with it", async () => {
    const asset = await saveFromBrowser<MapAsset>("map-assets", map("gone"), mapData)
    await payload.delete({
      collection: "map-assets",
      id: asset.id,
      context: { disableRevalidate: true },
    })
    expect(await statusOf(asset.url!)).toBe(404)
  })
})

describe("card pieces in S3", () => {
  const picture = async (color: string) => {
    const bytes = await sharp({ create: { width: 28, height: 28, channels: 4, background: color } })
      .webp()
      .toBuffer()
    return new File([new Uint8Array(bytes)], `gold-seal-${randomUUID()}.webp`, {
      type: "image/webp",
    })
  }

  /** As the card art repository's publish script does: the file goes through the server. */
  const publish = async (file: File, data: Record<string, unknown>, id?: number) => {
    const form = new FormData()
    form.set("_payload", JSON.stringify(data))
    form.set("file", file)
    const { doc } = await api<{ doc: CardPiece }>(
      `/card-pieces${id === undefined ? "" : `/${id}`}`,
      id === undefined ? "POST" : "PATCH",
      form,
    )
    return doc
  }

  it("replaces a published piece's picture and keeps its key and kind", async () => {
    const key = `gold-seal-${randomUUID()}`
    const data = { name: "Gold seal", key, kind: "mark", finish: "foil", size: 124 }
    const before = await publish(await picture("gold"), data)
    expect(await statusOf(before.url!)).toBe(200)
    expect(bucket.keys()).toContain(`card-pieces/${before.filename}`)

    const file = await picture("silver")
    const after = await publish(
      file,
      { ...data, name: "Seal", key: "other", kind: "paper" },
      before.id,
    )
    expect(after).toMatchObject({ id: before.id, name: "Seal", key, kind: "mark", width: 28 })
    expect(after.filename).toBe(file.name)
    expect(await statusOf(after.url!)).toBe(200)
    expect(await statusOf(before.url!)).toBe(404)
  })
})
