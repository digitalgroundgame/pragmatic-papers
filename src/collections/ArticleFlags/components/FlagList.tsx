"use client"

import { Button } from "@payloadcms/ui/elements/Button"
import { CheckIcon } from "lucide-react"
import { useState } from "react"

import { formatLongDate } from "@/utilities/formatDate"

import { type FlagReason, reasonLabels } from "../reasons"
import type { FlagView } from "../view"
import { RaiseForm } from "./FlagForms"
import { FlagRequest, FlagThread } from "./FlagRequest"
import type { Sent } from "./useSend"

import "./ArticleFlags.css"

export interface FlagListProps {
  /** Whether the user is an editor, who closes flags; its writers answer them. */
  canManage: boolean
  /** Newest first. */
  flags: FlagView[]
  onFlag: (reasons: FlagReason[], note: string) => Sent
  onMessage: (id: number, body: string) => Sent
  onFixed: (id: number) => Sent
}

/** Closed flags, a line each until opened. */
function FixedFlags({ flags }: { flags: FlagView[] }): React.ReactNode {
  return (
    <details className="article-flag__fixed">
      <summary>{flags.length} fixed</summary>
      {flags.map((flag) => (
        <details key={flag.id} className="article-flag__card">
          <summary>
            <CheckIcon aria-hidden="true" size={12} /> {reasonLabels(flag.reasons).join(", ")}
            {flag.fixedAt && (
              <span className="article-flag__by">, fixed {formatLongDate(flag.fixedAt)}</span>
            )}
          </summary>
          <FlagThread flag={flag} />
        </details>
      ))}
    </details>
  )
}

/** An article's flags: open ones in full, fixed ones folded away, and the form to raise another. */
export function FlagList({
  canManage,
  flags,
  onFlag,
  onMessage,
  onFixed,
}: FlagListProps): React.ReactNode {
  const [raising, setRaising] = useState(false)
  const open = flags.filter(({ status }) => status === "open")
  const fixed = flags.filter(({ status }) => status === "fixed")

  return (
    <section className="article-flag" aria-label="Flags">
      {flags.length > 0 && (
        // Focusable, so the keyboard can scroll it.
        <div className="article-flag__list" role="group" aria-label="Requests" tabIndex={0}>
          {open.map((flag) => (
            <FlagRequest
              key={flag.id}
              flag={flag}
              canManage={canManage}
              onMessage={(body) => onMessage(flag.id, body)}
              onFixed={() => onFixed(flag.id)}
            />
          ))}
          {fixed.length > 0 && <FixedFlags flags={fixed} />}
        </div>
      )}
      {raising ? (
        <RaiseForm canManage={canManage} onFlag={onFlag} onClose={() => setRaising(false)} />
      ) : (
        <Button
          size="small"
          buttonStyle="secondary"
          margin={false}
          onClick={() => setRaising(true)}
        >
          {canManage ? "Flag for work" : "Ask for help"}
        </Button>
      )}
    </section>
  )
}
