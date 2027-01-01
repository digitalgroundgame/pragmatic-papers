"use client"

import React, { useRef } from "react"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"

interface PopupSheetProps {
  open: boolean
  onDismiss: () => void
  title: string
  description?: string
  /** Under the description, where a phone shows them before what's beside it. */
  actions?: React.ReactNode
  children: React.ReactNode
}

/**
 * A campaign's popup: a modal panel over the bottom third of the page, taller when its content
 * needs it. Scrolling stops until the reader answers, and a tap on the page behind doesn't count
 * as one. Escape does, as in any dialog.
 */
export function PopupSheet({
  open,
  onDismiss,
  title,
  description,
  actions,
  children,
}: PopupSheetProps): React.ReactNode {
  const popup = useRef<HTMLDivElement>(null)
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onDismiss()} disablePointerDismissal>
      <SheetContent
        ref={popup}
        side="bottom"
        // Not a field: the reader didn't ask for this, and a phone would open its keyboard.
        initialFocus={popup}
        className="data-[side=bottom]:border-t-brand max-h-[90dvh] min-h-1/3 justify-center overflow-x-hidden overflow-y-auto outline-none data-[side=bottom]:border-t-4"
      >
        <div className="container grid max-w-5xl items-center gap-6 py-8 md:grid-cols-2 md:gap-12">
          <div className="space-y-2 pr-8 md:pr-0">
            <SheetTitle className="font-display text-4xl leading-none font-bold text-balance md:text-5xl">
              {title}
            </SheetTitle>
            {description ? (
              <SheetDescription className="text-base text-balance">{description}</SheetDescription>
            ) : null}
            {actions ? <div className="pt-4">{actions}</div> : null}
          </div>
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
