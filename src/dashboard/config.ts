import type { DashboardConfig } from "payload"

import type { User } from "@/payload-types"

import { isStaffDashboardOn } from "./experiment"
import { DEFAULT_LAYOUT, dashboardLayoutFor } from "./layout"
import { readDashboardView } from "./view"

/**
 * The admin dashboard, built on Payload's Modular Dashboard: per-role default layouts behind the
 * `staffDashboard` experiment. Payload adds its `collections` widget itself. Someone who switched to
 * the classic view (`ViewSwitch`) gets the collection cards alone.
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
    (await isStaffDashboardOn(req)) && (await readDashboardView(req)) === "role"
      ? dashboardLayoutFor(req.user as User | null)
      : DEFAULT_LAYOUT,
}
