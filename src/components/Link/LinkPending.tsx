"use client"

import { useLinkStatus } from "next/link"

/**
 * Marks the `next/link` around it while the page it opens is still loading, for globals.css to
 * show (`[data-link-pending]`). Next leaves the state out when the page was already prefetched.
 * Hidden, and gone the rest of the time, so it never takes part in the link's layout.
 */
export function LinkPending(): React.ReactNode {
  const { pending } = useLinkStatus()
  return pending ? <span hidden data-link-pending /> : null
}
