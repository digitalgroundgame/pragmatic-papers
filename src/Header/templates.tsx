"use client"

import { usePathname } from "next/navigation"
import type React from "react"

/**
 * The headers a page can wear: `default` is the site's (main nav, mega menu, ticker, actions,
 * centered logo); `minimal` is a left-aligned logo with a few links and the theme toggle, for
 * pages that bring their own navigation; `thin` is only the logo, over a one-line footer, for a
 * page with one thing to do (signing in); `none` is no header and no footer.
 */
export type HeaderTemplate = "default" | "minimal" | "thin" | "none"

/**
 * The routes that wear a header other than the default, by path: a route matches its own path
 * and everything under it. A route opts in by adding itself here.
 */
export const HEADER_TEMPLATES: readonly { path: string; template: HeaderTemplate }[] = [
  // The docs have their own sidebar, so the site's nav would only compete with it.
  { path: "/docs", template: "minimal" },
  { path: "/join", template: "thin" },
]

/** The header the page at `pathname` wears. */
export function headerTemplateFor(pathname: string | null): HeaderTemplate {
  if (!pathname) return "default"
  const route = HEADER_TEMPLATES.find(
    ({ path }) => pathname === path || pathname.startsWith(`${path}/`),
  )
  return route?.template ?? "default"
}

/**
 * Shows the header for the current route. The root layout renders every template on the server
 * and hands them in, since a layout can't see the path; this picks one, so only that one reaches
 * the page's HTML, and a client-side navigation swaps it without a round trip.
 */
export function HeaderTemplateSwitch({
  templates,
}: {
  templates: Record<Exclude<HeaderTemplate, "none">, React.ReactNode>
}): React.ReactNode {
  const template = headerTemplateFor(usePathname())
  return template === "none" ? null : templates[template]
}

/** Shows the footer that goes with the current route's header, as `HeaderTemplateSwitch` does. */
export function FooterTemplateSwitch({
  templates,
}: {
  templates: Record<"default" | "thin", React.ReactNode>
}): React.ReactNode {
  const template = headerTemplateFor(usePathname())
  if (template === "none") return null
  return template === "thin" ? templates.thin : templates.default
}
