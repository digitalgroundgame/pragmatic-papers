import { ViewTransition } from "react"

/**
 * Fades a page in when a client-side navigation opens it, as the old page crossfades out. Wrap a
 * `page.tsx`'s whole return in it: React runs `enter` only for a `ViewTransition` above every DOM
 * element of what was inserted. Whether it animates is up to the `pageTransitions` experiment
 * (`pageTransitionsAttributes`).
 */
export function PageEnter({ children }: { children: React.ReactNode }): React.ReactNode {
  return (
    // `default="none"`: only its arrival animates, never an update to the page it's on.
    <ViewTransition enter="page-enter" default="none">
      {children}
    </ViewTransition>
  )
}
