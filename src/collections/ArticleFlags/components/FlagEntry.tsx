import { Pill } from "@payloadcms/ui/elements/Pill"

import { AvatarChain } from "@/collections/Users/components/AdminAvatar/AvatarChain"
import { ROLE_ICONS } from "@/components/roleIcons"
import { formatLongDate } from "@/utilities/formatDate"

import type { FlagPerson } from "../people"

/** One message on a flag: who said it and when, then what they said. */
export function FlagEntry({
  person,
  date,
  title,
  children,
}: {
  /** Null once their account is gone. */
  person: FlagPerson | null
  /** ISO date-time. */
  date: string
  title: string
  children?: React.ReactNode
}): React.ReactNode {
  const role = person?.role
  const Icon = role ? ROLE_ICONS[role.key as keyof typeof ROLE_ICONS] : null
  return (
    <li className="article-flag__entry">
      <div className="article-flag__who">
        <AvatarChain
          sources={person?.avatarUrl ? [person.avatarUrl] : []}
          initials={person?.initials ?? "?"}
        />
        <div>
          <div className="article-flag__name">
            {person?.name ?? "Deleted account"}
            {role && (
              <Pill
                size="small"
                pillStyle={role.edits ? "dark" : "light"}
                alignIcon="left"
                icon={Icon && <Icon aria-hidden="true" size={12} />}
              >
                {role.label}
              </Pill>
            )}
          </div>
          <p className="article-flag__by">
            <time dateTime={date}>{formatLongDate(date)}</time>
          </p>
        </div>
      </div>
      <p className="article-flag__title">{title}</p>
      {children}
    </li>
  )
}
