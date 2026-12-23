import type { PayloadRequest } from "payload"

import { experimentOn } from "@/globals/SiteSettings/experimentOn"

/** Whether the `staffDashboard` experiment is on. */
export const isStaffDashboardOn = (req: PayloadRequest): Promise<boolean> =>
  experimentOn({ payload: req.payload, req }, "staffDashboard")
