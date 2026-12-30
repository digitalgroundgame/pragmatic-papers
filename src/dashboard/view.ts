import type { PayloadRequest } from "payload"

/** The preference that holds which dashboard someone chose. */
export const DASHBOARD_VIEW_KEY = "staff-dashboard-view"

/** Their role's dashboard, or Payload's collection cards alone. */
export type DashboardView = "role" | "classic"

/** The dashboard the signed-in user chose; their role's unless they switched to classic. */
export async function readDashboardView(req: PayloadRequest): Promise<DashboardView> {
  const { user } = req
  if (!user) return "role"
  const { docs } = await req.payload.find({
    collection: "payload-preferences",
    depth: 0,
    limit: 1,
    pagination: false,
    req,
    where: {
      and: [
        { key: { equals: DASHBOARD_VIEW_KEY } },
        { "user.relationTo": { equals: user.collection } },
        { "user.value": { equals: user.id } },
      ],
    },
  })
  return docs[0]?.value === "classic" ? "classic" : "role"
}
