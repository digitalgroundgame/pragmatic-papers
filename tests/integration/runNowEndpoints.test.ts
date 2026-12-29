import { createLocalReq, type Payload, type PayloadRequest } from "payload"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import { createArticle } from "./helpers/content"
import { createUser, getPayload } from "./helpers/testUsers"

let payload: Payload

beforeAll(async () => {
  payload = await getPayload()
})

const created: Array<number | string> = []

afterEach(async () => {
  await payload.delete({
    collection: "payload-jobs",
    where: { id: { in: created.splice(0) } },
    overrideAccess: true,
  })
})

describe("POST /api/article-recommendations/run", () => {
  it("runs the job it queued, not one that was already waiting", async () => {
    // The task fails when there's nothing published to recommend.
    await createArticle({ authors: [(await createUser("writer")).id] })
    const waiting = await payload.jobs.queue({ task: "syncShopifyProducts", input: {} })
    const endpoint = payload.config.endpoints.find((e) => e.path === "/article-recommendations/run")
    const admin = await createUser("admin")
    const req = (await createLocalReq({ user: admin }, payload)) as PayloadRequest

    const res = await endpoint!.handler(req)
    const { jobId, result } = (await res.json()) as {
      jobId: number
      result: { jobStatus?: Record<string, { status: string }> }
    }
    created.push(waiting.id, jobId)

    // Payload deletes a job once it succeeds, so the response is the only record of it.
    expect(result.jobStatus).toEqual({ [jobId]: { status: "success" } })
    const stillWaiting = await payload.findByID({
      collection: "payload-jobs",
      id: waiting.id,
      depth: 0,
    })
    expect(stillWaiting.completedAt).toBeFalsy()
    expect(stillWaiting.processing).toBe(false)
  })
})
