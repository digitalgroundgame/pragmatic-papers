import type { WidgetInstance } from "payload"

import { AUTHOR_ROLES, hasRole } from "@/access/roles"
import type { User } from "@/payload-types"

/** Payload's own widget: a card for every collection and global the user can read. */
const COLLECTIONS: WidgetInstance = { widgetSlug: "collections", width: "full" }

/**
 * The dashboard a staff member starts with, by role. Access rules still decide what each role
 * can open; this only decides what's put in front of them. Someone who rearranges their
 * dashboard keeps their own layout (Payload saves it as a preference).
 */
export function dashboardLayoutFor(user: User | null | undefined): WidgetInstance[] {
  const layout: WidgetInstance[] = []
  if (hasRole(user, AUTHOR_ROLES)) layout.push({ widgetSlug: "my-articles", width: "full" })
  layout.push(COLLECTIONS)
  return layout
}

/** Payload's dashboard before the experiment: the collection cards alone. */
export const DEFAULT_LAYOUT: WidgetInstance[] = [COLLECTIONS]
