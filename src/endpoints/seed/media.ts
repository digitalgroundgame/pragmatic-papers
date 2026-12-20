import type { Payload, File } from "payload"
import type { Media } from "@/payload-types"

const MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  ogg: "audio/ogg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  flac: "audio/flac",
}

const PLACEHOLDER_FORMATS = {
  jpg: "jpeg",
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
  gif: "gif",
} as const
const PLACEHOLDER_SIZE = { width: 1200, height: 800 }
const PLACEHOLDER_SECONDS = 2
const SAMPLE_RATE = 8000

const extensionOf = (url: string) => url.split(".").pop()?.toLowerCase() || ""

/** A size a URL ends with, as picsum.photos writes it: `/1920/400.jpg`. */
function sizeIn(url: string): { width: number; height: number } {
  const match = /\/(\d{2,4})\/(\d{2,4})(?:\.\w+)?$/.exec(url)
  return match ? { width: Number(match[1]), height: Number(match[2]) } : PLACEHOLDER_SIZE
}

/** A short silent WAV: 8-bit mono PCM, where 128 is silence. */
function silentWav(): Buffer {
  const samples = SAMPLE_RATE * PLACEHOLDER_SECONDS
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36 + samples, 4)
  header.write("WAVEfmt ", 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(SAMPLE_RATE, 24)
  header.writeUInt32LE(SAMPLE_RATE, 28) // bytes a second
  header.writeUInt16LE(1, 32) // bytes a sample
  header.writeUInt16LE(8, 34) // bits a sample
  header.write("data", 36)
  header.writeUInt32LE(samples, 40)
  return Buffer.concat([header, Buffer.alloc(samples, 128)])
}

/**
 * A stand-in for a file the seed couldn't download, made here so seeding works with no
 * network (a cloud session, a plane): a flat grey image of the size the URL asks for, or two
 * seconds of silence for audio. Answers undefined for a type it can't make.
 */
export async function placeholderFile(
  url: string,
): Promise<{ data: Buffer; extension: string } | undefined> {
  const extension = extensionOf(url)
  if (MIME_TYPES[extension]?.startsWith("audio/")) return { data: silentWav(), extension: "wav" }
  if (!(extension in PLACEHOLDER_FORMATS)) return undefined
  const { default: sharp } = await import("sharp")
  const data = await sharp({
    create: { ...sizeIn(url), channels: 3, background: { r: 148, g: 148, b: 148 } },
  })
    .toFormat(PLACEHOLDER_FORMATS[extension as keyof typeof PLACEHOLDER_FORMATS])
    .toBuffer()
  return { data, extension }
}

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { credentials: "include", method: "GET" })
  if (!res.ok) throw new Error(`Failed to fetch file from ${url}, status: ${res.status}`)
  return Buffer.from(await res.arrayBuffer())
}

export interface FetchOptions {
  /**
   * Answer a placeholder of the same kind (`placeholderFile`) when the download fails,
   * rather than throw. Only the seed asks for it: anything that copies real content must
   * fail instead of saving a grey image in its place.
   */
  placeholder?: boolean
}

/** Fetches a file from a URL and returns a File object compatible with Payload. */
export async function fetchFileByURL(
  url: string,
  { placeholder: orPlaceholder = false }: FetchOptions = {},
): Promise<File> {
  let data: Buffer
  let extension = extensionOf(url)
  let baseName = url.split("/").pop() || `file-${Date.now()}`
  try {
    data = await download(url)
  } catch (error) {
    const placeholder = orPlaceholder ? await placeholderFile(url) : undefined
    if (!placeholder) throw error
    console.warn(`Couldn't download ${url}; seeding a placeholder instead.`)
    data = placeholder.data
    if (placeholder.extension !== extension) {
      baseName = `${baseName.replace(/\.\w+$/, "")}.${placeholder.extension}`
      extension = placeholder.extension
    }
  }

  // Prefix with a run-specific timestamp so repeated seed runs never trigger
  // Payload's filename-increment logic, which hits a Drizzle buildQuery bug.
  const name = `${Date.now()}-${baseName}`

  return {
    name,
    data,
    mimetype: MIME_TYPES[extension] || `image/${extension}`,
    size: data.byteLength,
  }
}

/**
 * Creates a media document in Payload from a URL.
 *
 * Retries up to `maxAttempts` times on Drizzle internal errors (e.g.
 * `Symbol(drizzle:Columns)` or `_uuid` undefined), which can occur when
 * Next.js hot-reloads the adapter mid-run or when the DB is in a partially
 * cleaned state. On the final attempt, `additionalData` (e.g. caption) is
 * stripped to maximise the chance of success. A download that fails is retried the same
 * way; with `placeholder`, the last attempt uploads a stand-in instead, with its data kept.
 *
 * @param payload - Payload instance
 * @param url - URL of the file to fetch
 * @param alt - Alt text for the media
 * @param additionalData - Optional additional data to include (e.g., caption)
 * @param options - `placeholder`: see `FetchOptions`
 * @returns The created media document
 */
export async function createMediaFromURL(
  payload: Payload,
  url: string,
  alt: string,
  additionalData?: Partial<Omit<Media, "id" | "alt">>,
  { placeholder = false }: FetchOptions = {},
): Promise<Media> {
  const maxAttempts = 3
  let failedDownloads = 0

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    // On the last attempt, strip optional data so only core fields remain, unless every
    // failure so far was the download's: then the data was never the trouble.
    const isLastAttempt = attempt === maxAttempts
    const onlyDownloadsFailed = failedDownloads === attempt - 1
    const useAdditionalData = additionalData && (!isLastAttempt || onlyDownloadsFailed)

    try {
      // Re-fetch the file on each attempt so the filename timestamp is fresh,
      // which avoids Payload's filename-conflict increment path on retries.
      const file = await fetchFileByURL(url, { placeholder: placeholder && isLastAttempt }).catch(
        (error: unknown) => {
          failedDownloads++
          throw error
        },
      )
      return await payload.create({
        collection: "media",
        data: { alt, ...(useAdditionalData ? additionalData : {}) },
        file,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      if (attempt < maxAttempts) {
        payload.logger.warn(
          `Media upload attempt ${attempt}/${maxAttempts} failed for "${alt}", retrying. Error: ${message}`,
        )
        // Brief pause to let the adapter settle after a hot-reload reset
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt))
      } else {
        throw err
      }
    }
  }

  // Unreachable — TypeScript requires explicit return/throw after the loop
  throw new Error(`Failed to upload media "${alt}" after ${maxAttempts} attempts`)
}

const STOCK_IMAGE_BASE =
  "https://raw.githubusercontent.com/payloadcms/payload/refs/heads/main/templates/website/src/endpoints/seed"
const STOCK_IMAGE_ALT = "Curving abstract shapes with an orange and blue gradient"

/** Uploads the four stock images every seeded article draws its media from. */
export function createStockMedia(payload: Payload): Promise<Media[]> {
  return Promise.all(
    ["image-post1.webp", "image-post2.webp", "image-post3.webp", "image-hero1.webp"].map((name) =>
      createMediaFromURL(payload, `${STOCK_IMAGE_BASE}/${name}`, STOCK_IMAGE_ALT, undefined, {
        placeholder: true,
      }),
    ),
  )
}
