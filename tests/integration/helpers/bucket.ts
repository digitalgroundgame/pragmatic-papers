import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"

import { vi } from "vitest"

const BUCKET = "test-bucket"

interface StoredObject {
  body: Buffer
  contentType: string
}

export interface TestBucket {
  /** The key of every object in the bucket, sorted. */
  keys: () => string[]
  stop: () => Promise<void>
}

/** The bytes inside the AWS SDK's `<hex size>[;extension]\r\n<bytes>\r\n` framing of a stream. */
function decodeAwsChunked(raw: Buffer): Buffer {
  const parts: Buffer[] = []
  let offset = 0
  for (;;) {
    const lineEnd = raw.indexOf("\r\n", offset)
    const size = lineEnd < 0 ? NaN : parseInt(raw.toString("latin1", offset, lineEnd), 16)
    if (Number.isNaN(size)) throw new Error("Malformed aws-chunked body")
    if (size === 0) return Buffer.concat(parts)
    parts.push(raw.subarray(lineEnd + 2, lineEnd + 2 + size))
    offset = lineEnd + 2 + size + 2
  }
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  const raw = Buffer.concat(chunks)
  return req.headers["content-encoding"]?.includes("aws-chunked") ? decodeAwsChunked(raw) : raw
}

function send(req: IncomingMessage, res: ServerResponse, object: StoredObject | undefined): void {
  if (!object) {
    res.writeHead(404, { "Content-Type": "application/xml" })
    res.end(req.method === "HEAD" ? undefined : "<Error><Code>NoSuchKey</Code></Error>")
    return
  }
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "")
  const total = object.body.length
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Math.min(Number(range[2]), total - 1) : total - 1
  const body = object.body.subarray(start, end + 1)
  res.writeHead(range ? 206 : 200, {
    "Content-Type": object.contentType,
    "Content-Length": body.length,
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${total}` } : {}),
  })
  res.end(req.method === "HEAD" ? undefined : body)
}

/**
 * Starts an in-memory S3 bucket in this process and turns S3 storage on, set up as production
 * is. It answers the calls Payload's storage plugin makes, and serves public files at Supabase's
 * address, so a test can fetch the URLs readers get. It doesn't check signatures, and anything
 * else it's asked for (a multipart upload, over 50 MB) fails with a 501.
 *
 * The Payload config reads these variables as it loads, so import whatever loads it
 * (`./testUsers`) after this resolves.
 */
export async function startBucket(): Promise<TestBucket> {
  const objects = new Map<string, StoredObject>()

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const url = new URL(req.url ?? "/", "http://bucket")
    const path = decodeURIComponent(url.pathname)
    const publicPath = `/storage/v1/object/public/${BUCKET}/`
    if (req.method === "GET" && path.startsWith(publicPath)) {
      return send(req, res, objects.get(path.slice(publicPath.length)))
    }

    const key = path.startsWith(`/${BUCKET}/`) ? path.slice(BUCKET.length + 2) : ""
    if (!key || url.searchParams.has("uploads") || url.searchParams.has("uploadId")) {
      res.writeHead(501).end()
      return
    }
    switch (req.method) {
      case "GET":
      case "HEAD":
        return send(req, res, objects.get(key))
      case "PUT": {
        const body = await readBody(req)
        if (req.headers["if-none-match"] === "*" && objects.has(key)) {
          res.writeHead(412).end()
          return
        }
        objects.set(key, { body, contentType: req.headers["content-type"] ?? "" })
        res.writeHead(200, { ETag: `"${objects.size}"` }).end()
        return
      }
      case "DELETE":
        objects.delete(key)
        res.writeHead(204).end()
        return
      default:
        res.writeHead(501).end()
    }
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      console.error("Test bucket:", error)
      res.writeHead(500).end()
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  vi.stubEnv("USE_LOCAL_STORAGE", "false")
  vi.stubEnv("SUPABASE_URL", origin)
  vi.stubEnv("S3_ENDPOINT", origin)
  vi.stubEnv("S3_BUCKET", BUCKET)
  vi.stubEnv("S3_REGION", "us-east-1")
  vi.stubEnv("S3_ACCESS_KEY_ID", "test")
  vi.stubEnv("S3_SECRET_ACCESS_KEY", "test")

  return {
    keys: () => [...objects.keys()].sort(),
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
        server.closeAllConnections()
      }),
  }
}
