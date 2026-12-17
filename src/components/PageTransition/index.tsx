import { cache, ViewTransition } from "react"

import { claimName, sharedName, type SharedPart } from "./names"

export { sharedName } from "./names"

const claimedNames = cache(() => new Set<string>())

/**
 * Marks `children` as the `part` of the page at `path`: on a card linking there, and on that
 * page itself. Following the link morphs one into the other. Passes `children` through for a
 * path whose page doesn't take part, and for a name already used on this page. Whether it
 * animates is up to the `pageTransitions` experiment (`pageTransitionsAttributes`).
 *
 * `children` must be one element, laid out as a single box.
 */
export function SharedElement({
  path,
  part,
  children,
}: {
  path: string
  part: SharedPart
  children: React.ReactNode
}): React.ReactNode {
  const name = sharedName(path, part)
  if (!name || !claimName(claimedNames(), name)) return children
  return (
    // `default="none"`: only the pair's own morph animates, never an unrelated transition.
    <ViewTransition name={name} share={`morph-${part}`} default="none">
      {children}
    </ViewTransition>
  )
}
