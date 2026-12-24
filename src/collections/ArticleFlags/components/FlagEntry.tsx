import { Pill } from "@payloadcms/ui/elements/Pill"

import { AvatarChain } from "@/collections/Users/components/AdminAvatar/AvatarChain"
import { ROLE_ICONS } from "@/components/roleIcons"
import { formatLongDate } from "@/utilities/formatDate"

import type { FlagPerson } from "../people"

/** One side of a flag as a card: who said it and when, then what they said. */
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
    <article className="article-flag__card" aria-label={title}>
      <header className="article-flag__who">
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
      </header>
      <h3 className="article-flag__title">{title}</h3>
      {children}
    </article>
  )
}
