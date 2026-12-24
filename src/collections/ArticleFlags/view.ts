import type { ArticleFlag } from "@/payload-types"

import { type FlagPerson, flagPerson } from "./people"
import type { FlagMessageKind, FlagReason } from "./reasons"

export interface FlagMessage {
  kind: FlagMessageKind
  body?: string | null
  by: FlagPerson | null
  /** ISO date-time. */
  at: string
}

/** A flag as the article's sidebar shows it. */
export interface FlagView {
  id: number
  status: ArticleFlag["status"]
  waitingOn: ArticleFlag["waitingOn"]
  reasons: FlagReason[]
  note?: string | null
  /** ISO date-time it was raised. */
  createdAt: string
  /** Null once their account is gone. */
  flaggedBy: FlagPerson | null
  /** ISO date-time an editor closed it. */
  fixedAt?: string | null
  messages: FlagMessage[]
}

/** The view of a flag whose people were populated with `FLAG_PERSON_FIELDS`. */
export const flagView = (flag: ArticleFlag): FlagView => ({
  id: flag.id,
  status: flag.status,
  waitingOn: flag.waitingOn,
  reasons: flag.reasons,
  note: flag.note,
  createdAt: flag.createdAt,
  flaggedBy: flagPerson(flag.flaggedBy),
  fixedAt: flag.fixedAt,
  messages: (flag.messages ?? []).map(({ kind, body, by, at }) => ({
    kind,
    body,
    by: flagPerson(by),
    at,
  })),
})
