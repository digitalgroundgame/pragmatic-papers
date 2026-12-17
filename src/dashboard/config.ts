import type { DashboardConfig } from "payload"

import type { User } from "@/payload-types"

import { isStaffDashboardOn } from "./experiment"
import { DEFAULT_LAYOUT, dashboardLayoutFor } from "./layout"

/**
 * The admin dashboard, built on Payload's Modular Dashboard: per-role default layouts behind the
 * `staffDashboard` experiment. Payload adds its `collections` widget itself.
 */
export const dashboard: DashboardConfig = {
  widgets: [
    {
      slug: "my-articles",
      label: "My articles",
      Component: "@/dashboard/widgets/MyArticles#MyArticlesWidget",
      minWidth: "medium",
    },
  ],
  defaultLayout: async ({ req }) =>
    (await isStaffDashboardOn(req)) ? dashboardLayoutFor(req.user as User | null) : DEFAULT_LAYOUT,
}
