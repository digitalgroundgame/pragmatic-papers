import type { PayloadRequest, WidgetServerProps } from "payload"
import { Suspense } from "react"

import { isStaffDashboardOn } from "@/dashboard/experiment"

import { loadMyArticles } from "./load"
import { MyArticlesList, MyArticlesLoading } from "./MyArticlesList"

/** Reads the articles and renders the list. Renders nothing while `staffDashboard` is off. */
export async function MyArticlesContent({
  req,
}: {
  req: PayloadRequest
}): Promise<React.ReactNode> {
  if (!(await isStaffDashboardOn(req))) return null
  const articles = await loadMyArticles(req)
  return <MyArticlesList articles={articles} adminRoute={req.payload.config.routes.admin} />
}

/**
 * The "My articles" dashboard widget. Its query streams in behind a Suspense boundary, so the
 * dashboard shows without waiting for it.
 */
export function MyArticlesWidget({ req }: WidgetServerProps): React.ReactNode {
  return (
    <Suspense fallback={<MyArticlesLoading adminRoute={req.payload.config.routes.admin} />}>
      <MyArticlesContent req={req} />
    </Suspense>
  )
}
