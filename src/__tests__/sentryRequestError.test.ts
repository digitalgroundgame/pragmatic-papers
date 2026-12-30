import * as Sentry from "@sentry/nextjs"
import { APIError, UnauthorizedError } from "payload"
import { afterEach, describe, expect, it, vi } from "vitest"

import { isSessionEnded, onRequestError } from "../sentryRequestError"

vi.mock("@sentry/nextjs", () => ({ captureRequestError: vi.fn() }))

const request = { path: "/admin/collections/users/41", method: "POST", headers: {} }
const context = {
  routerKind: "App Router",
  routePath: "/admin/[[...segments]]",
  routeType: "action",
} as const

afterEach(() => {
  vi.mocked(Sentry.captureRequestError).mockClear()
})

describe("isSessionEnded", () => {
  it("matches only Payload's 401 UnauthorizedError", () => {
    expect(isSessionEnded(new UnauthorizedError())).toBe(true)
    expect(isSessionEnded(new APIError("Unauthorized", 403))).toBe(false)
    expect(isSessionEnded(new Error("Unauthorized"))).toBe(false)
    expect(isSessionEnded(undefined)).toBe(false)
  })
})

describe("onRequestError", () => {
  it("skips an ended session", () => {
    onRequestError(new UnauthorizedError(), request, context)

    expect(Sentry.captureRequestError).not.toHaveBeenCalled()
  })

  it("reports anything else", () => {
    const error = new Error("Invalid Server Actions request.")
    onRequestError(error, request, context)

    expect(Sentry.captureRequestError).toHaveBeenCalledWith(error, request, context)
  })
})
