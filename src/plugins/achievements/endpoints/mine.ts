import type { Endpoint, PayloadRequest } from "payload"

import { MINE_PATH, NEXT_PATH } from "../constants"
import { type NextGoals, nextGoals } from "../next"
import { achievementsFor } from "../read"
import type { AchievementUser, HeldAchievement, ResolvedAchievementsConfig } from "../types"

const noStore = { "Cache-Control": "private, no-store" }

/** What `GET /api/achievements/mine` answers. */
export interface MyAchievements {
  achievements: HeldAchievement[]
}

/**
 * Answers the signed-in reader, never cached: 404 while achievements are switched off, 401 for
 * someone signed out.
 */
const forReader =
  (
    config: ResolvedAchievementsConfig,
    answer: (req: PayloadRequest, user: AchievementUser) => Promise<MyAchievements | NextGoals>,
  ): Endpoint["handler"] =>
  async (req) => {
    if (!(await config.enabled(req.payload))) {
      return Response.json({ message: "Not Found" }, { status: 404 })
    }
    const user = await config.currentUser(req)
    if (!user) {
      return Response.json({ message: "Sign in first." }, { status: 401, headers: noStore })
    }
    return Response.json(await answer(req, user), { headers: noStore })
  }

/** `GET /api/achievements/mine`: every achievement the reader holds, for their account page. */
export const mineEndpoint = (config: ResolvedAchievementsConfig): Endpoint => ({
  path: MINE_PATH,
  method: "get",
  handler: forReader(config, async (req, user) => {
    const held = await achievementsFor(req.payload, [user], config, req)
    return { achievements: held.get(String(user.id)) ?? [] }
  }),
})

/** `GET /api/achievements/next`: what the reader can earn next, each with an article to open. */
export const nextEndpoint = (config: ResolvedAchievementsConfig): Endpoint => ({
  path: NEXT_PATH,
  method: "get",
  handler: forReader(config, async (req, user) => ({ goals: await nextGoals(req, user, config) })),
})
