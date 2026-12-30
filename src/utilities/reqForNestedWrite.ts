import {
  CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY,
  isolateObjectProperty,
  type PayloadRequest,
} from "payload"

/**
 * `req` for a write made inside an upload collection's hook: the same transaction and user,
 * without the upload. Every Payload write ends by deleting the temp file its `req` names, so
 * one given the upload's own `req` deletes the file before the storage plugin has read it.
 */
export function reqForNestedWrite(req: PayloadRequest): PayloadRequest {
  const nested = isolateObjectProperty(req, ["context", "file"])
  nested.context = { ...req.context }
  delete nested.context[CLIENT_UPLOAD_TEMP_FILE_PATH_CONTEXT_KEY]
  nested.file = undefined
  return nested
}
