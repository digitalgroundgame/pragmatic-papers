import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { PINNED_HEADER_CLASS } from "@/components/PageTransition"
import { HeaderLogo } from "@/Header/chrome"
import { cn } from "@/utilities/utils"
import React from "react"

/** The `thin` header: the logo, linking home, and nothing to lead a reader off the page. */
export function ThinHeader(): React.JSX.Element {
  return (
    <header className={cn("container flex justify-center py-3", PINNED_HEADER_CLASS)}>
      <PrefetchLink href="/" aria-label="Link to Home" className="inline-flex items-center">
        <HeaderLogo />
      </PrefetchLink>
    </header>
  )
}
