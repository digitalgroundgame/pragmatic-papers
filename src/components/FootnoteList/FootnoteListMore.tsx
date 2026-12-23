"use client"

import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Separator } from "@/components/ui/separator"
import { ChevronDownIcon } from "lucide-react"
import React, { useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { cn } from "@/utilities/utils"

/** Where a hidden source is hidden: on phones only (wider screens preview it), or everywhere. */
export type HiddenFrom = "phones" | "all"

interface FootnoteListMoreProps {
  /** How many sources the list holds in all, for the trigger's label. */
  total: number
  /** Whether wider screens hide any sources too. Without, only phones get the toggle. */
  hidesOnWideScreens: boolean
  /** The whole list, rendered on the server, its hidden sources marked `data-hidden`. */
  children: React.ReactNode
}

/** Tailwind's `md` breakpoint, where the wide preview starts. */
const WIDE = "(min-width: 48rem)"

function hashTarget(hash: string): HTMLElement | null {
  const id = decodeURIComponent(hash.slice(1))
  return id ? document.getElementById(id) : null
}

/**
 * A long source list, previewed until the reader asks for the rest. Every hidden source is
 * `hidden="until-found"`, at every width, so find in page reaches it (and opens the list,
 * through `beforematch`), and a link to one (a footnote's `[n]` in the text, or a URL ending
 * in `#footnote-n`) opens the list too.
 */
export function FootnoteListMore({
  total,
  hidesOnWideScreens,
  children,
}: FootnoteListMoreProps): React.ReactElement {
  const [open, setOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const hiddenSources = (): HTMLElement[] =>
    Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-hidden]") ?? [])

  const holds = (target: HTMLElement | null): target is HTMLElement => {
    const source = target?.closest<HTMLElement>("[data-hidden]")
    if (!source || !listRef.current?.contains(source)) return false
    return source.dataset.hidden === "all" || !window.matchMedia(WIDE).matches
  }

  // React can't render `hidden="until-found"` (it writes `hidden` as a boolean), so it's set
  // here: taken off every hidden source on opening, and put back on closing, including on any
  // the browser revealed for find in page. The first run also lifts `data-pending`, which hid
  // them until now.
  useLayoutEffect(() => {
    for (const source of hiddenSources()) {
      if (open) source.removeAttribute("hidden")
      else source.setAttribute("hidden", "until-found")
    }
    listRef.current?.removeAttribute("data-pending")
  }, [open])

  const openFor = useEffectEvent((hash: string, scroll: boolean) => {
    const target = hashTarget(hash)
    if (!holds(target)) return
    // Open synchronously, so the target is visible by the time the browser scrolls to it.
    flushSync(() => setOpen(true))
    if (scroll) target.scrollIntoView()
  })

  useEffect(() => {
    // flushSync can't flush inside an effect, so open for the page's hash once React is done.
    queueMicrotask(() => openFor(window.location.hash, true))

    const onHashChange = (): void => openFor(window.location.hash, true)
    // Capture runs before the link's own navigation, which then scrolls to the opened
    // target; it also covers clicking the same `[n]` twice, which changes no hash.
    const onClick = (event: MouseEvent): void => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("a[href^='#']")
      if (link) openFor(link.hash, false)
    }
    // The browser is about to reveal a hidden source, for find in page or for a link to it.
    // It goes by the attribute, not by what's drawn, so it also fires for the sources wider
    // screens already show: those keep the list closed and get the attribute back, once the
    // browser has taken it off (after this event), so phones still hide them.
    const onBeforeMatch = (event: Event): void => {
      if (!(event.target instanceof HTMLElement)) return
      const source: HTMLElement = event.target
      if (holds(event.target)) return setOpen(true)
      setTimeout(() => source.setAttribute("hidden", "until-found"))
    }

    const list = listRef.current
    window.addEventListener("hashchange", onHashChange)
    document.addEventListener("click", onClick, true)
    list?.addEventListener("beforematch", onBeforeMatch, true)
    return () => {
      window.removeEventListener("hashchange", onHashChange)
      document.removeEventListener("click", onClick, true)
      list?.removeEventListener("beforematch", onBeforeMatch, true)
    }
  }, [])

  // With nothing past the wide preview, only phones have sources to reveal.
  const phonesOnly = !hidesOnWideScreens && "md:hidden"

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="group/sources">
      <div ref={listRef} id={listId} data-pending="" className="group/list">
        {children}
      </div>
      {/* Fades the last previewed sources into the page while the rest are hidden. */}
      <div
        aria-hidden
        data-slot="footnote-list-fade"
        className={cn(
          "to-background pointer-events-none relative -mt-12 h-12 bg-linear-to-b from-transparent transition-opacity duration-200 motion-reduce:transition-none",
          open && "opacity-0",
          phonesOnly,
        )}
      />
      {/* The button sits on a rule that closes the list, preview and rest alike. */}
      <div className={cn("relative mt-3 flex justify-center", phonesOnly)}>
        <Separator className="absolute inset-x-0 top-1/2" />
        <CollapsibleTrigger
          aria-controls={listId}
          render={<Button variant="branded" size="sm" className="relative" />}
        >
          {open ? "Show fewer sources" : `Show all ${total} sources`}
          <ChevronDownIcon
            aria-hidden
            className="transition-transform group-hover/button:translate-y-0.5 group-aria-expanded/button:rotate-180 group-aria-expanded/button:group-hover/button:-translate-y-0.5 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
      </div>
    </Collapsible>
  )
}
