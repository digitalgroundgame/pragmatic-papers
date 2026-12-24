"use client"

import { CheckboxInput, TextareaInput } from "@payloadcms/ui"
import { Button } from "@payloadcms/ui/elements/Button"
import { Pill } from "@payloadcms/ui/elements/Pill"
import { useState } from "react"

import { formatLongDate } from "@/utilities/formatDate"

import { FLAG_REASONS, type FlagReason, reasonLabels } from "../reasons"

import "./FlagNote.css"

export interface OpenFlag {
  id: number
  reasons: FlagReason[]
  note?: string | null
  /** ISO date-time it was flagged. */
  createdAt: string
  /** The name of who flagged it; absent once their account is gone. */
  flaggedBy?: string | null
  /** What its writer said when they called it ready for another look. */
  reply?: string | null
  /** ISO date-time a writer called it ready; absent until one does. */
  readyAt?: string | null
  readyBy?: string | null
}

export interface FlagNoteProps {
  /** Whether the user may close the flag (editors and up); its writers answer it instead. */
  canManage: boolean
  flag: OpenFlag | null
  busy?: boolean
  error?: string | null
  onFlag: (reasons: FlagReason[], note: string) => void
  onFixed: () => void
  onReady: (reply: string) => void
}

const NOTE_MAX = 500

function FlagForm({
  canManage,
  busy,
  onFlag,
  onCancel,
}: {
  canManage: boolean
  busy: boolean
  onFlag: FlagNoteProps["onFlag"]
  onCancel: () => void
}): React.ReactNode {
  const [reasons, setReasons] = useState<FlagReason[]>([])
  const [note, setNote] = useState("")

  const toggle = (reason: FlagReason): void =>
    setReasons((current) =>
      current.includes(reason) ? current.filter((one) => one !== reason) : [...current, reason],
    )

  return (
    <>
      <fieldset className="article-flag__reasons">
        <legend>What does it need?</legend>
        {FLAG_REASONS.map(({ value, label }) => (
          <CheckboxInput
            key={value}
            id={`flag-reason-${value}`}
            label={label}
            checked={reasons.includes(value)}
            onToggle={() => toggle(value)}
          />
        ))}
      </fieldset>
      <TextareaInput
        path="flagNote"
        label="Note"
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, NOTE_MAX))}
      />
      <p className="article-flag__by">
        {canManage ? "Its writers and the other editors" : "The editors and its other writers"} are
        told, and see the note.
      </p>
      <div className="article-flag__actions">
        <Button
          size="small"
          margin={false}
          disabled={busy || reasons.length === 0}
          onClick={() => onFlag(reasons, note.trim())}
        >
          {busy ? "Sending…" : canManage ? "Flag article" : "Ask for help"}
        </Button>
        <Button
          size="small"
          buttonStyle="secondary"
          margin={false}
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </>
  )
}

function ReadyForm({
  busy,
  onReady,
  onCancel,
}: {
  busy: boolean
  onReady: FlagNoteProps["onReady"]
  onCancel: () => void
}): React.ReactNode {
  const [reply, setReply] = useState("")

  return (
    <>
      <TextareaInput
        path="flagReply"
        label="Reply (optional)"
        rows={2}
        value={reply}
        onChange={(event) => setReply(event.target.value.slice(0, NOTE_MAX))}
      />
      <div className="article-flag__actions">
        <Button size="small" margin={false} disabled={busy} onClick={() => onReady(reply.trim())}>
          {busy ? "Sending…" : "Tell an editor"}
        </Button>
        <Button
          size="small"
          buttonStyle="secondary"
          margin={false}
          disabled={busy}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </>
  )
}

/**
 * An article's open flag, with the button that closes it for an editor or answers it for one of
 * its writers, or the form that flags it.
 */
export function FlagNote({
  canManage,
  flag,
  busy = false,
  error,
  onFlag,
  onFixed,
  onReady,
}: FlagNoteProps): React.ReactNode {
  const [writing, setWriting] = useState(false)
  const [answering, setAnswering] = useState(false)

  return (
    <section className="article-flag" aria-label="Flag for work">
      {flag ? (
        <>
          <p className="article-flag__title">Needs work</p>
          <div className="article-flag__pills">
            {reasonLabels(flag.reasons).map((label) => (
              <Pill key={label} pillStyle="warning" size="small">
                {label}
              </Pill>
            ))}
          </div>
          {flag.note && <p className="article-flag__text">{flag.note}</p>}
          <p className="article-flag__by">
            Flagged {flag.flaggedBy ? `by ${flag.flaggedBy} ` : ""}on{" "}
            {formatLongDate(flag.createdAt)}
          </p>
          {flag.readyAt && (
            <>
              <p className="article-flag__title">Ready for another look</p>
              {flag.reply && <p className="article-flag__text">{flag.reply}</p>}
              <p className="article-flag__by">
                Said {flag.readyBy ? `by ${flag.readyBy} ` : ""}on {formatLongDate(flag.readyAt)}
              </p>
            </>
          )}
          {!canManage && !flag.readyAt && answering && (
            <ReadyForm busy={busy} onReady={onReady} onCancel={() => setAnswering(false)} />
          )}
          {!canManage && !flag.readyAt && !answering && (
            <Button
              size="small"
              buttonStyle="secondary"
              margin={false}
              onClick={() => setAnswering(true)}
            >
              Ready for another look
            </Button>
          )}
          {canManage && (
            <Button
              size="small"
              buttonStyle="secondary"
              margin={false}
              disabled={busy}
              onClick={() => {
                setWriting(false)
                onFixed()
              }}
            >
              {busy ? "Saving…" : "Mark fixed"}
            </Button>
          )}
        </>
      ) : writing ? (
        <FlagForm
          canManage={canManage}
          busy={busy}
          onFlag={onFlag}
          onCancel={() => setWriting(false)}
        />
      ) : (
        <Button
          size="small"
          buttonStyle="secondary"
          margin={false}
          onClick={() => setWriting(true)}
        >
          {canManage ? "Flag for work" : "Ask for help"}
        </Button>
      )}
      {error && (
        <p role="alert" className="article-flag__error">
          {error}
        </p>
      )}
    </section>
  )
}
