import { createLocalReq, type Payload, type PayloadRequest } from "payload"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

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
    const waiting = await payload.jobs.queue({ task: "syncShopifyProducts", input: {} })
    const endpoint = payload.config.endpoints.find((e) => e.path === "/article-recommendations/run")
    const admin = await createUser("admin")
    const req = (await createLocalReq({ user: admin }, payload)) as PayloadRequest

    const res = await endpoint!.handler(req)
    const { jobId } = (await res.json()) as { jobId: number }
    created.push(waiting.id, jobId)

    const ran = await payload.findByID({ collection: "payload-jobs", id: jobId, depth: 0 })
    expect(ran).toMatchObject({
      taskSlug: "updateRecommendations",
      completedAt: expect.any(String),
    })
    const stillWaiting = await payload.findByID({
      collection: "payload-jobs",
      id: waiting.id,
      depth: 0,
    })
    expect(stillWaiting.completedAt).toBeFalsy()
    expect(stillWaiting.processing).toBe(false)
  })
})
