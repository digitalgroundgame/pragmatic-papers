"use client"

import { useEffect } from "react"

/** How long smooth scrolling stays off after Back or Forward, while the browser restores the page's scroll. */
export const RESTORE_WINDOW_MS = 1000

/**
 * Makes Back and Forward land on the page's saved scroll position instead of gliding there.
 * `<html>` scrolls smoothly for in-page links (globals.css), and the browser's own restore follows
 * that unless smooth scrolling is turned off around it.
 */
export function InstantHistoryScroll(): null {
  useEffect(() => {
    // Browsers without the Navigation API keep the smooth restore.
    if (!("navigation" in window)) return
    const { navigation } = window
    const html = document.documentElement
    let timer: ReturnType<typeof setTimeout> | undefined

    const smoothAgain = () => {
      clearTimeout(timer)
      html.style.removeProperty("scroll-behavior")
    }
    const onNavigate = (event: NavigateEvent) => {
      if (event.navigationType !== "traverse") return
      html.style.scrollBehavior = "auto"
      clearTimeout(timer)
      timer = setTimeout(smoothAgain, RESTORE_WINDOW_MS)
    }

    navigation.addEventListener("navigate", onNavigate)
    return () => {
      navigation.removeEventListener("navigate", onNavigate)
      smoothAgain()
    }
  }, [])
  return null
}
