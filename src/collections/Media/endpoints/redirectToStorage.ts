import type { PayloadRequest, Where } from "payload"

import type { Media } from "@/payload-types"

interface UploadHandlerArgs {
  params: { clientUploadContext?: unknown; filename: string }
}

/** The URL of the stored file `filename` names: the original upload or one of its sizes. */
function fileURL(media: Media, filename: string): string | null | undefined {
  if (media.filename === filename) return media.url
  return Object.values(media.sizes ?? {}).find((size) => size?.filename === filename)?.url
}

/** A permanent redirect to the bucket URL of the file `filename` names, or a 404. */
async function redirect(req: PayloadRequest, filename: string): Promise<Response> {
  const upload = req.payload.collections.media?.config.upload
  const sizes = typeof upload === "object" ? (upload.imageSizes ?? []) : []
  const where: Where = {
    or: [
      { filename: { equals: filename } },
      ...sizes.map(({ name }) => ({ [`sizes.${name}.filename`]: { equals: filename } })),
    ],
  }
  const {
    docs: [media],
  } = await req.payload.find({
    collection: "media",
    where,
    depth: 0,
    limit: 1,
    pagination: false,
    overrideAccess: false,
    req,
  })
  const url = media && fileURL(media, filename)
  if (!url?.startsWith("https://")) {
    return Response.json({ errors: [{ message: "Not Found" }] }, { status: 404 })
  }
  return new Response(null, {
    status: 308,
    headers: { Location: url, "Cache-Control": "public, max-age=86400" },
  })
}

/**
 * `/api/media/file/<filename>` with the files in the bucket. Payload's own handler reads them
 * from disk, which holds none, so links from before the move answered 500. It sends them to
 * the file's bucket URL instead. Local storage, and client uploads, keep Payload's handler.
 */
export function redirectToStorage(
  req: PayloadRequest,
  { params }: UploadHandlerArgs,
): Promise<Response> | void {
  if (process.env.USE_LOCAL_STORAGE === "true" || "clientUploadContext" in params) return
  return redirect(req, params.filename)
}
