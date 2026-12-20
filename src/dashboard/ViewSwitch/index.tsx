import type { ServerProps } from "payload"

import type { User } from "@/payload-types"

import { isStaffDashboardOn } from "../experiment"
import { DEFAULT_LAYOUT, dashboardLayoutFor } from "../layout"
import { readDashboardView } from "../view"
import { ViewSwitchButton } from "./ViewSwitchButton"

/**
 * Above the dashboard: switches between the role's dashboard and Payload's collection cards.
 * Shown only while the experiment is on, to someone whose role has a dashboard of its own.
 */
export async function DashboardViewSwitch({
  payload,
  user,
}: ServerProps): Promise<React.JSX.Element | null> {
  if (!user || !payload) return null
  const req = { payload, user } as Parameters<typeof isStaffDashboardOn>[0]
  if (!(await isStaffDashboardOn(req))) return null
  if (dashboardLayoutFor(user as User).length === DEFAULT_LAYOUT.length) return null
  return <ViewSwitchButton view={await readDashboardView(req)} />
}
