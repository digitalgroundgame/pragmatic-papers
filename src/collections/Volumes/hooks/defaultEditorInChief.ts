import { hasRole } from "@/access/roles"
import type { User } from "@/payload-types"

/** A chief editor who starts a volume holds its byline until someone else is picked. */
export const defaultEditorInChief = ({ user }: { user?: User | null }): number | undefined =>
  user && hasRole(user, "chief-editor") ? user.id : undefined
