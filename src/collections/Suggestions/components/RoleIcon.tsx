import { Tooltip } from "@payloadcms/ui/elements/Tooltip"
import { useState } from "react"

import { ROLE_ICONS } from "@/components/roleIcons"

import type { SuggestionPerson } from "../people"

/** Someone's staff role as its icon, named on hover or focus. */
export function RoleIcon({
  role,
}: {
  role: NonNullable<SuggestionPerson["role"]>
}): React.ReactNode {
  const [named, setNamed] = useState(false)
  const Icon = ROLE_ICONS[role.key as keyof typeof ROLE_ICONS]
  return (
    <span
      role="img"
      aria-label={role.label}
      tabIndex={0}
      className="suggestion__role"
      data-editor={role.edits || undefined}
      onMouseEnter={() => setNamed(true)}
      onMouseLeave={() => setNamed(false)}
      onFocus={() => setNamed(true)}
      onBlur={() => setNamed(false)}
    >
      <Icon aria-hidden="true" size={14} strokeWidth={2.25} />
      {named && (
        // Below the icon, since the scrolling list would cut it off above the first one.
        <Tooltip position="bottom" staticPositioning delay={0}>
          {/* An element, so Tooltip doesn't add a `title` and the browser a second tooltip. */}
          <span>{role.label}</span>
        </Tooltip>
      )}
    </span>
  )
}
