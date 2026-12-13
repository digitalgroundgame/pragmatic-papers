"use client"

import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Separator } from "@/components/ui/separator"
import { ChevronDownIcon } from "lucide-react"
import React, { useEffect, useEffectEvent, useRef, useState } from "react"
import { flushSync } from "react-dom"

import { cn } from "@/utilities/utils"

interface FootnoteListMoreProps {
  /** How many sources the list holds in all, for the trigger's label. */
  total: number
  /** The rest of the list, rendered on the server. */
  children: React.ReactNode
}

function hashTarget(hash: string): HTMLElement | null {
  const id = decodeURIComponent(hash.slice(1))
  return id ? document.getElementById(id) : null
}

/**
 * The sources past the preview, closed until the reader asks for them. They stay in the
 * page while closed (`hidden="until-found"`), so find in page and a link to one of them
 * (a footnote's `[n]` in the text, or a URL ending in `#footnote-n`) open the list.
 */
export function FootnoteListMore({ total, children }: FootnoteListMoreProps): React.ReactElement {
  const [open, setOpen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  const holds = (target: HTMLElement | null): target is HTMLElement =>
    !!target && !!panelRef.current?.contains(target)

  // Chromium opens the panel on its own (`beforematch`); other browsers need this.
  const openFor = useEffectEvent((hash: string, scroll: boolean) => {
    const target = hashTarget(hash)
    if (!holds(target)) return
    // Open synchronously, so the target is visible by the time the browser scrolls to it.
    flushSync(() => setOpen(true))
    if (scroll) target.scrollIntoView()
  })

  useEffect(() => {
    openFor(window.location.hash, true)

    const onHashChange = (): void => openFor(window.location.hash, true)
    // Capture runs before the link's own navigation, which then scrolls to the opened
    // target; it also covers clicking the same `[n]` twice, which changes no hash.
    const onClick = (event: MouseEvent): void => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>("a[href^='#']")
      if (link) openFor(link.hash, false)
    }

    window.addEventListener("hashchange", onHashChange)
    document.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("hashchange", onHashChange)
      document.removeEventListener("click", onClick, true)
    }
  }, [])

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      {/* Fades the last previewed sources into the page while the rest are hidden. */}
      <div
        aria-hidden
        data-slot="footnote-list-fade"
        className={cn(
          "to-background pointer-events-none relative -mt-20 h-20 bg-linear-to-b from-transparent transition-opacity duration-200 motion-reduce:transition-none",
          open && "opacity-0",
        )}
      />
      <CollapsibleContent
        ref={panelRef}
        hiddenUntilFound
        className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none"
      >
        {children}
      </CollapsibleContent>
      {/* The button sits on a rule that closes the list, preview and rest alike. */}
      <div className="relative mt-3 flex justify-center">
        <Separator className="absolute inset-x-0 top-1/2" />
        <CollapsibleTrigger
          render={<Button variant="outline" size="sm" className="bg-background relative" />}
        >
          {open ? "Show fewer sources" : `Show all ${total} sources`}
          <ChevronDownIcon
            aria-hidden
            className="transition-transform group-aria-expanded/button:rotate-180 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
      </div>
    </Collapsible>
  )
}
