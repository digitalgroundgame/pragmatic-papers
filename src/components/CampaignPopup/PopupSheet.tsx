"use client"

import React, { useRef } from "react"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/utilities/utils"

interface PopupSheetProps {
  open: boolean
  onDismiss: () => void
  title: string
  description?: string
  /** Hangs out of the panel, over the page: above the words on a phone, beside them elsewhere. */
  floating?: React.ReactNode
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
  floating,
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
        className={cn(
          "data-[side=bottom]:border-t-brand min-h-1/3 justify-center outline-none data-[side=bottom]:border-t-4",
          !floating && "max-h-[90dvh] overflow-y-auto",
          // On a phone the words start right under what floats, with the button level with the heading.
          floating && "max-sm:min-h-0 max-sm:[&>[data-slot=sheet-close]]:top-7",
        )}
      >
        <div
          className={cn(
            "container grid max-w-5xl items-center gap-6 py-8 md:grid-cols-2 md:gap-12",
            // Beside the words from a narrower width, so a phone on its side has room for both, and
            // clear of the close button.
            floating && "max-sm:py-6 sm:grid-cols-2 sm:pr-14",
          )}
        >
          <div
            className={cn(
              "space-y-2 pr-8 md:pr-0",
              // What floats can't be clipped, so only the words scroll. The padding is for focus rings.
              floating && "-m-1 max-h-[60dvh] overflow-y-auto p-1",
            )}
          >
            <SheetTitle className="font-display text-4xl leading-none font-bold text-balance md:text-5xl">
              {title}
            </SheetTitle>
            {description ? (
              <SheetDescription className="text-base text-balance">{description}</SheetDescription>
            ) : null}
            {floating ? <div className="pt-4">{children}</div> : null}
          </div>
          {floating ?? children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
