import { AvatarChain } from "@/collections/Users/components/AdminAvatar/AvatarChain"
import { formatLongDate } from "@/utilities/formatDate"

import type { SuggestionPerson } from "../people"
import { RoleIcon } from "./RoleIcon"

/** One message on a suggestion: who said it and when, then what they said. */
export function SuggestionEntry({
  person,
  date,
  title,
  children,
}: {
  /** Null once their account is gone. */
  person: SuggestionPerson | null
  /** ISO date-time. */
  date: string
  title: string
  children?: React.ReactNode
}): React.ReactNode {
  const role = person?.role
  return (
    <li className="suggestion__entry">
      <div className="suggestion__who">
        <AvatarChain
          sources={person?.avatarUrl ? [person.avatarUrl] : []}
          initials={person?.initials ?? "?"}
        />
        <div>
          <div className="suggestion__name">
            {person?.name ?? "Deleted account"}
            {role && <RoleIcon role={role} />}
          </div>
          <p className="suggestion__by">
            <time dateTime={date}>{formatLongDate(date)}</time>
          </p>
        </div>
      </div>
      <p className="suggestion__title">{title}</p>
      {children}
    </li>
  )
}
