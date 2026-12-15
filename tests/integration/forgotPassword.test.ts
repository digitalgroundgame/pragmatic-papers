import type { Payload } from "payload"
import { beforeAll, describe, expect, it, vi } from "vitest"

import { getSiteURL } from "@/utilities/getURL"
import { createUser, getPayload } from "./helpers/testUsers"

// Payload builds a reset link from the request's host unless told otherwise. Through the
// production Worker's gateway that host isn't the admin's, so the link comes from SERVER_URL.

let payload: Payload

beforeAll(async () => {
  payload = await getPayload()
})

describe("forgot password", () => {
  it("emails a link to the admin's reset page on SERVER_URL", async () => {
    const user = await createUser("writer")
    const sendEmail = vi.spyOn(payload.email, "sendEmail").mockResolvedValue(null)

    try {
      await payload.forgotPassword({
        collection: "users",
        data: { email: user.email },
        // The save of the reset token runs the users hooks; nothing here renders pages.
        req: {
          context: { disableRevalidate: true },
          headers: new Headers({ host: "origin.example.com" }),
        } as never,
      })

      expect(sendEmail).toHaveBeenCalledTimes(1)
      const [message] = sendEmail.mock.calls[0]!
      expect(message).toMatchObject({
        to: user.email,
        subject: "Reset your password for The Pragmatic Papers",
      })
      expect(message.html).toMatch(
        new RegExp(
          `href="${getSiteURL().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/admin/reset/\\w+"`,
        ),
      )
    } finally {
      sendEmail.mockRestore()
    }
  })

  it("sends a member nothing, since they can't sign in to the admin", async () => {
    const member = await createUser("member")
    const sendEmail = vi.spyOn(payload.email, "sendEmail").mockResolvedValue(null)

    try {
      await payload.forgotPassword({
        collection: "users",
        data: { email: member.email },
        req: { context: { disableRevalidate: true } } as never,
      })
      expect(sendEmail).not.toHaveBeenCalled()
    } finally {
      sendEmail.mockRestore()
    }
  })
})
