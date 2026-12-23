import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { getGlobal } from "@/data/globals"
import React from "react"
import { Copyright } from "./Copyright"

/** The footer under the `thin` header: one row, with the copyright and the theme toggle. */
export async function ThinFooter(): Promise<React.ReactElement> {
  const { copyright } = await getGlobal("footer", 2)

  return (
    <footer className="container flex items-center justify-center gap-2 py-3">
      <Copyright copyright={copyright} />
      <LazyModeToggle location="footer" />
    </footer>
  )
}
