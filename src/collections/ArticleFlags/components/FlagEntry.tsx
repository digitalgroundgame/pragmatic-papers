import { AvatarChain } from "@/collections/Users/components/AdminAvatar/AvatarChain"
import { formatLongDate } from "@/utilities/formatDate"

import type { FlagPerson } from "../people"
import { RoleIcon } from "./RoleIcon"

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
            {role && <RoleIcon role={role} />}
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
