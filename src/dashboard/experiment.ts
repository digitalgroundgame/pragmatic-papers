import type { PayloadRequest } from "payload"

import { experimentOn } from "@/globals/SiteSettings/experimentOn"

export const isStaffDashboardOn = (req: PayloadRequest): Promise<boolean> =>
  experimentOn({ payload: req.payload, req }, "staffDashboard")
