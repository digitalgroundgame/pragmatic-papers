import type { PayloadRequest } from "payload"

/**
 * Whether the `staffDashboard` experiment is on. Read through the request's Payload rather than
 * `isExperimentEnabled`, whose `@/data` import would loop back into the Payload config that
 * registers the dashboard.
 */
export async function isStaffDashboardOn(req: PayloadRequest): Promise<boolean> {
  const settings = await req.payload.findGlobal({
    slug: "site-settings",
    depth: 0,
    overrideAccess: true,
    req,
  })
  return settings.experiments?.staffDashboard === true
}
