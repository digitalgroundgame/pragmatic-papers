import { Button } from "@payloadcms/ui/elements/Button"
import { Pill } from "@payloadcms/ui/elements/Pill"
import { useState } from "react"

import { type FlagMessageKind, reasonLabels } from "../reasons"
import type { FlagMessage, FlagView } from "../view"
import { FlagEntry } from "./FlagEntry"
import { FlagError, MessageForm } from "./FlagForms"
import { type Sent, useSend } from "./useSend"

const TITLES: Record<FlagMessageKind, string> = {
  ready: "Ready for another look",
  "not-yet": "Not yet",
  reply: "Reply",
}

function Message({ kind, body, by, at }: FlagMessage): React.ReactNode {
  return (
    <FlagEntry person={by} date={at} title={TITLES[kind]}>
      {body && <p className="article-flag__text">{body}</p>}
    </FlagEntry>
  )
}

/** What was asked for, then every message since, oldest first. */
export function FlagThread({
  flag,
  foldEarlier = false,
}: {
  flag: FlagView
  /** Folds away all but the last message, so it and the buttons after it stay in view. */
  foldEarlier?: boolean
}): React.ReactNode {
  const earlier = foldEarlier ? flag.messages.slice(0, -1) : []
  return (
    <ol className="article-flag__thread">
      <FlagEntry
        person={flag.flaggedBy}
        date={flag.createdAt}
        title={flag.flaggedBy?.role?.edits === false ? "Wants help" : "Needs work"}
      >
        <div className="article-flag__pills">
          {reasonLabels(flag.reasons).map((label) => (
            <Pill key={label} pillStyle="warning" size="small">
              {label}
            </Pill>
          ))}
        </div>
        {flag.note && <p className="article-flag__text">{flag.note}</p>}
      </FlagEntry>
      {earlier.length > 0 && (
        <li className="article-flag__entry">
          <details className="article-flag__earlier">
            <summary>
              {earlier.length} earlier {earlier.length === 1 ? "reply" : "replies"}
            </summary>
            <ol className="article-flag__thread">
              {earlier.map((message) => (
                <Message key={message.at} {...message} />
              ))}
            </ol>
          </details>
        </li>
      )}
      {flag.messages.slice(earlier.length).map((message) => (
        <Message key={message.at} {...message} />
      ))}
    </ol>
  )
}

/** An open flag as a card: its thread, then what the viewer can do next. */
export function FlagRequest({
  flag,
  canManage,
  onMessage,
  onFixed,
}: {
  flag: FlagView
  /** Whether the user is an editor, who closes flags or sends them back; its writers answer. */
  canManage: boolean
  onMessage: (body: string) => Sent
  onFixed: () => Sent
}): React.ReactNode {
  const [writing, setWriting] = useState(false)
  const { busy, error, send } = useSend()
  const called = flag.waitingOn === "editor" && flag.messages.at(-1)?.kind === "ready"
  const canAnswer = canManage ? flag.waitingOn === "editor" : !called
  const answer = canManage ? (called ? "Not yet" : "Reply") : "Ready for another look"

  return (
    <article
      className="article-flag__card"
      aria-label={`${reasonLabels(flag.reasons).join(", ")}, open`}
    >
      <FlagThread flag={flag} foldEarlier />
      {writing && canAnswer ? (
        <MessageForm
          id={flag.id}
          label={canManage ? "What does it still need?" : "Reply (optional)"}
          submitLabel={canManage ? "Tell its writers" : "Tell an editor"}
          required={canManage}
          onSend={onMessage}
          onClose={() => setWriting(false)}
        />
      ) : (
        (canManage || canAnswer) && (
          <div className="article-flag__actions">
            {canManage && (
              <Button
                size="small"
                buttonStyle="secondary"
                margin={false}
                disabled={busy}
                onClick={() => void send(onFixed())}
              >
                {busy ? "Saving…" : "Mark fixed"}
              </Button>
            )}
            {canAnswer && (
              <Button
                size="small"
                buttonStyle="secondary"
                margin={false}
                disabled={busy}
                onClick={() => setWriting(true)}
              >
                {answer}
              </Button>
            )}
          </div>
        )
      )}
      <FlagError message={error} />
    </article>
  )
}
