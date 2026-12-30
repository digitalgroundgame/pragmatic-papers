import {
  CrownIcon,
  type LucideIcon,
  MicIcon,
  PenLineIcon,
  ShieldCheckIcon,
  SquarePenIcon,
} from "lucide-react"

import type { Role } from "@/access/roles"

/** Each staff role's icon, beside comments and in the admin alike. */
export const ROLE_ICONS: Record<Exclude<Role, "member">, LucideIcon> = {
  admin: ShieldCheckIcon,
  "chief-editor": CrownIcon,
  editor: SquarePenIcon,
  writer: PenLineIcon,
  narrator: MicIcon,
}
