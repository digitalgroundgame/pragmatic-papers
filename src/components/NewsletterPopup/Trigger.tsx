"use client"

import { usePathname } from "next/navigation"
import React, { useEffect, useRef, useState } from "react"

import type { NewsletterPanel, NewsletterPanelProps } from "./Panel"
import { isFromSearch, isReadingPage, whenReading } from "./timing"

// The dialog's code loads when it's about to show, so it isn't in every page's JavaScript.
const load = (): Promise<typeof NewsletterPanel | null> =>
  import("./Panel").then(
    (m) => m.NewsletterPanel,
    () => null,
  )

/** Waits for the moment to ask, then opens the panel over the page the reader is on. */
export function NewsletterPopupTrigger(
  props: Omit<NewsletterPanelProps, "open" | "onClose">,
): React.ReactNode {
  const pathname = usePathname()
  // The page the visit began on, until the reader leaves it.
  const landing = useRef<string | null>(pathname)
  const [Panel, setPanel] = useState<typeof NewsletterPanel | null>(null)
  const [openOn, setOpenOn] = useState<string | null>(null)

  useEffect(() => {
    if (landing.current !== pathname) landing.current = null
    if (!isReadingPage(pathname)) return
    if (landing.current !== null && isFromSearch(document.referrer)) return

    let cancelled = false
    const stop = whenReading(() => {
      void load().then((component) => {
        if (cancelled || !component) return
        setPanel(() => component)
        setOpenOn(pathname)
      })
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [pathname])

  if (!Panel) return null
  return <Panel {...props} open={openOn === pathname} onClose={() => setOpenOn(null)} />
}
