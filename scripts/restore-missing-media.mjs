// Puts back media files that are missing from production's bucket.
//
// Run from the root of the checkout (after `pnpm install`), with production's
// S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY set:
//
//   node --env-file="$HOME/prod-media.env" scripts/restore-missing-media.mjs
//     says what it would do, changes nothing
//   node --env-file="$HOME/prod-media.env" scripts/restore-missing-media.mjs --write
//     uploads the missing files
//
// It only adds files under names that are missing. It never overwrites or deletes a file, and
// never touches the database. Keep the env file outside the repo and delete it afterwards.

/* eslint-disable no-console -- the output is the report */
import { createHash } from "node:crypto"
import { readdirSync, readFileSync, realpathSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const root = process.cwd()
const require = createRequire(path.join(root, "package.json"))
const sharp = require("sharp")
const storage = realpathSync(path.join(root, "node_modules/@payloadcms/storage-s3"))
const { S3Client, GetObjectCommand, ListObjectsV2Command, PutObjectCommand } = createRequire(
  path.join(storage, "package.json"),
)("@aws-sdk/client-s3")

const write = process.argv.includes("--write")
const SITE = process.env.SITE_URL ?? "https://pragmaticpapers.com"
const env = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`${name} isn't set`)
  return value
}
const Bucket = env("S3_BUCKET")
const s3 = new S3Client({
  endpoint: env("S3_ENDPOINT"),
  region: env("S3_REGION"),
  forcePathStyle: true,
  credentials: {
    accessKeyId: env("S3_ACCESS_KEY_ID"),
    secretAccessKey: env("S3_SECRET_ACCESS_KEY"),
  },
})

/** Every object's key. */
async function listKeys() {
  const keys = new Set()
  let ContinuationToken
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket, ContinuationToken }))
    for (const { Key } of page.Contents ?? []) keys.add(Key)
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined
  } while (ContinuationToken)
  return keys
}

async function listMedia() {
  const docs = []
  for (let page = 1; ; page++) {
    const res = await fetch(`${SITE}/api/media?limit=300&depth=0&page=${page}`)
    if (!res.ok) throw new Error(`Reading the Media library: ${res.status}`)
    const body = await res.json()
    docs.push(...body.docs)
    if (!body.hasNextPage) return docs
  }
}

const read = async (Key) =>
  Buffer.from(
    await (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body.transformToByteArray(),
  )

const keyOf = (url) =>
  decodeURIComponent(new URL(url).pathname.split(`/public/${Bucket}/`)[1] ?? "")
const stemOf = (key) => key.slice(0, key.length - path.posix.extname(key).length)
const RASTER = /\.(jpe?g|jfif|png|avif|webp|gif|tiff?)$/i

/** The help docs' images in the repo, by the start of the Media filename they upload as. */
const repoFiles = new Map(
  readdirSync(path.join(root, "src/docs"), { recursive: true })
    .filter((file) => RASTER.test(file))
    .map((file) => {
      const bytes = readFileSync(path.join(root, "src/docs", file))
      const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 8)
      return [`docs-${hash}-${stemOf(path.basename(file))}`, bytes]
    }),
)

/** `bytes` as the format `key` names, resized to `size` when given. */
async function convert(bytes, key, size) {
  let image = sharp(bytes).rotate()
  if (size) image = image.resize(size.width, size.height, { fit: "cover" })
  const format = /\.jpe?g$/i.test(key) ? "jpeg" : /\.png$/i.test(key) ? "png" : "webp"
  const { data, info } = await image.toFormat(format).toBuffer({ resolveWithObject: true })
  return { data, info, type: `image/${format}` }
}

const near = (a, b) => Math.abs(a - b) <= 1
const keys = await listKeys()
// The bucket names what the browser uploaded, so match it whatever its extension's case.
const byStem = new Map()
for (const key of keys) {
  if (RASTER.test(key)) byStem.set(stemOf(key), [...(byStem.get(stemOf(key)) ?? []), key])
}

const counts = { restored: 0, "restored from the largest copy": 0, lost: 0, failed: 0 }
const media = (await listMedia()).filter(
  (doc) => doc.url && /^image\/(jpeg|png|webp|avif)$/.test(doc.mimeType ?? ""),
)

async function restore(doc) {
  const key = keyOf(doc.url)
  const sizes = Object.values(doc.sizes ?? {}).filter((size) => size?.url && size.width)
  const missingSizes = sizes.filter((size) => !keys.has(keyOf(size.url)))
  if (!key || (keys.has(key) && !missingSizes.length)) return

  const put = async (Key, { data, type }) => {
    if (keys.has(Key)) throw new Error(`${Key} already exists`)
    if (write) await s3.send(new PutObjectCommand({ Bucket, Key, Body: data, ContentType: type }))
  }

  let source = keys.has(key) ? key : null
  let bytes = source ? await read(source) : (repoFiles.get(stemOf(key)) ?? null)
  if (bytes && !source) source = "src/docs"
  let outcome = "restored"
  let original = bytes && !keys.has(key) ? await convert(bytes, key) : null

  if (!bytes) {
    // The same picture under its uploaded extension, if its dimensions are the library's.
    for (const candidate of byStem.get(stemOf(key)) ?? []) {
      const found = await read(candidate)
      const converted = await convert(found, key).catch(() => null)
      if (
        converted &&
        near(converted.info.width, doc.width) &&
        near(converted.info.height, doc.height)
      ) {
        source = candidate
        bytes = found
        original = converted
        break
      }
    }
  }
  if (!bytes) {
    // Otherwise the widest copy with the picture's own shape (not the square or link-card crops).
    const [copy] = sizes
      .filter((size) => keys.has(keyOf(size.url)))
      .filter((size) => near(size.width * (doc.height / doc.width), size.height))
      .sort((a, b) => b.width - a.width)
    if (copy) {
      source = keyOf(copy.url)
      bytes = await read(source)
      original = await convert(bytes, key, { width: doc.width, height: doc.height })
      outcome = "restored from the largest copy"
    }
  }
  if (!bytes) {
    counts.lost++
    console.log(`LOST      ${doc.id}  ${key}  (upload it again in the admin)`)
    return
  }

  if (original) await put(key, original)
  for (const size of missingSizes) {
    const sizeKey = keyOf(size.url)
    await put(sizeKey, await convert(bytes, sizeKey, { width: size.width, height: size.height }))
  }
  counts[outcome]++
  const extra = missingSizes.length ? ` and ${missingSizes.length} sizes` : ""
  console.log(`${write ? "restored " : "would add"} ${doc.id}  ${key}${extra}  from ${source}`)
}

const queue = [...media]
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let doc = queue.shift(); doc; doc = queue.shift()) {
      try {
        await restore(doc)
      } catch (error) {
        counts.failed++
        console.log(`FAILED    ${doc.id}  ${doc.filename}: ${error.message}`)
      }
    }
  }),
)
console.log(`\n${write ? "Done" : "Dry run, nothing changed"}. ${JSON.stringify(counts)}`)
if (counts.failed) process.exitCode = 1
