import { existsSync } from "node:fs"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import {
  CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY,
  type PayloadRequest,
  unlinkClientUploadTempFile,
} from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { updateProfileImageURLs } from "@/collections/Users/avatar"
import { grantPublicProfile } from "@/collections/Users/hooks/grantPublicProfile"

import { reqForNestedWrite } from "../reqForNestedWrite"

let dir: string
let tempFilePath: string

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "upload-"))
  tempFilePath = path.join(dir, "file")
  await writeFile(tempFilePath, "bytes")
})
afterEach(() => rm(dir, { recursive: true, force: true }))

/** The request of a browser upload, and a Payload whose writes end with its own cleanup. */
function uploadRequest() {
  const update = vi.fn(({ req }: { req: PayloadRequest }) => unlinkClientUploadTempFile({ req }))
  const req = {
    context: { [CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY]: tempFilePath, disableRevalidate: true },
    file: { name: "photo.jpg", tempFilePath },
    payload: { update, logger: { error: vi.fn() } },
    transactionID: "t1",
  } as unknown as PayloadRequest
  return { req, update }
}

describe("reqForNestedWrite", () => {
  it("shares the transaction and the rest of the context, but not the upload", () => {
    const { req } = uploadRequest()
    const nested = reqForNestedWrite(req)
    expect(nested.transactionID).toBe("t1")
    expect(nested.context).toEqual({ disableRevalidate: true })
    expect(nested.file).toBeUndefined()
    expect(req.context[CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY]).toBe(tempFilePath)
    expect(req.file).toMatchObject({ name: "photo.jpg" })
  })
})

describe("Media's hooks that write to users", () => {
  it.each([
    ["updateProfileImageURLs", updateProfileImageURLs],
    ["grantPublicProfile", grantPublicProfile(() => 7)],
  ])("%s keeps the uploaded file for the storage plugin", async (_name, hook) => {
    const { req, update } = uploadRequest()
    await hook({
      doc: { id: 1, url: "/api/media/file/photo.webp" },
      operation: "update",
      req,
    } as never)
    expect(update).toHaveBeenCalledOnce()
    expect(existsSync(tempFilePath)).toBe(true)
  })
})
