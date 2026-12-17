import type { WidgetServerProps } from "payload"

import { isStaffDashboardOn } from "@/dashboard/experiment"

import { loadMyArticles } from "./load"
import { MyArticlesList } from "./MyArticlesList"

/** The "My articles" dashboard widget. Renders nothing while `staffDashboard` is off. */
export async function MyArticlesWidget({ req }: WidgetServerProps): Promise<React.ReactNode> {
  if (!(await isStaffDashboardOn(req))) return null
  const articles = await loadMyArticles(req)
  return <MyArticlesList articles={articles} adminRoute={req.payload.config.routes.admin} />
}
