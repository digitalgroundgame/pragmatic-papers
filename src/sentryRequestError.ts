import * as Sentry from "@sentry/nextjs"

/**
 * Payload's 401 `UnauthorizedError`, from any request whose session has ended or never
 * existed: most often an admin tab left open past its token's expiry, which keeps calling
 * server functions until the editor signs in again. The editor is sent to the login screen
 * either way, so it isn't an error to act on.
 */
export function isSessionEnded(err: unknown): boolean {
  const { name, status } = (err ?? {}) as { name?: unknown; status?: unknown }
  return name === "UnauthorizedError" && status === 401
}

/** Next's `onRequestError`, reporting to Sentry all but an ended session. */
export function onRequestError(...args: Parameters<typeof Sentry.captureRequestError>): void {
  if (isSessionEnded(args[0])) return
  Sentry.captureRequestError(...args)
}
