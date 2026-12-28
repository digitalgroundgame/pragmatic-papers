import { Button } from "@payloadcms/ui/elements/Button"
import { Pill } from "@payloadcms/ui/elements/Pill"
import { useState } from "react"

import { type SuggestionMessageKind, reasonLabels } from "../reasons"
import type { SuggestionMessage, SuggestionView } from "../view"
import { SuggestionEntry } from "./SuggestionEntry"
import { SuggestionError, MessageForm } from "./SuggestionForms"
import { type Sent, useSend } from "./useSend"

const TITLES: Record<SuggestionMessageKind, string> = {
  ready: "Ready for another look",
  "not-yet": "Not yet",
  reply: "Reply",
}

function Message({ kind, body, by, at }: SuggestionMessage): React.ReactNode {
  return (
    <SuggestionEntry person={by} date={at} title={TITLES[kind]}>
      {body && <p className="suggestion__text">{body}</p>}
    </SuggestionEntry>
  )
}

/** What was asked for, then every message since, oldest first. */
export function SuggestionThread({
  suggestion,
  foldEarlier = false,
}: {
  suggestion: SuggestionView
  /** Folds away all but the last message, so it and the buttons after it stay in view. */
  foldEarlier?: boolean
}): React.ReactNode {
  const earlier = foldEarlier ? suggestion.messages.slice(0, -1) : []
  return (
    <ol className="suggestion__thread">
      <SuggestionEntry
        person={suggestion.suggestedBy}
        date={suggestion.createdAt}
        title={suggestion.suggestedBy?.role?.edits === false ? "Wants help" : "Suggested changes"}
      >
        <div className="suggestion__pills">
          {reasonLabels(suggestion.reasons).map((label) => (
            <Pill key={label} pillStyle="warning" size="small">
              {label}
            </Pill>
          ))}
        </div>
        {suggestion.note && <p className="suggestion__text">{suggestion.note}</p>}
      </SuggestionEntry>
      {earlier.length > 0 && (
        <li className="suggestion__entry">
          <details className="suggestion__earlier">
            <summary>
              {earlier.length} earlier {earlier.length === 1 ? "reply" : "replies"}
            </summary>
            <ol className="suggestion__thread">
              {earlier.map((message) => (
                <Message key={message.at} {...message} />
              ))}
            </ol>
          </details>
        </li>
      )}
      {suggestion.messages.slice(earlier.length).map((message) => (
        <Message key={message.at} {...message} />
      ))}
    </ol>
  )
}

/** An open suggestion as a card: its thread, then what the viewer can do next. */
export function SuggestionCard({
  suggestion,
  canManage,
  onMessage,
  onFixed,
}: {
  suggestion: SuggestionView
  /** Whether the user is an editor, who closes suggestions or sends them back; its writers answer. */
  canManage: boolean
  onMessage: (body: string) => Sent
  onFixed: () => Sent
}): React.ReactNode {
  const [writing, setWriting] = useState(false)
  const { busy, error, send } = useSend()
  const called = suggestion.waitingOn === "editor" && suggestion.messages.at(-1)?.kind === "ready"
  const canAnswer = canManage ? suggestion.waitingOn === "editor" : !called
  const answer = canManage ? (called ? "Not yet" : "Reply") : "Ready for another look"

  return (
    <article
      className="suggestion__card"
      aria-label={`${reasonLabels(suggestion.reasons).join(", ")}, open`}
    >
      <SuggestionThread suggestion={suggestion} foldEarlier />
      {writing && canAnswer ? (
        <MessageForm
          id={suggestion.id}
          label={canManage ? "What does it still need?" : "Reply (optional)"}
          submitLabel={canManage ? "Tell its writers" : "Tell an editor"}
          required={canManage}
          onSend={onMessage}
          onClose={() => setWriting(false)}
        />
      ) : (
        (canManage || canAnswer) && (
          <div className="suggestion__actions">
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
      <SuggestionError message={error} />
    </article>
  )
}
