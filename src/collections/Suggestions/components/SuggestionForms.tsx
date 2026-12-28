import { CheckboxInput, TextareaInput } from "@payloadcms/ui"
import { Button } from "@payloadcms/ui/elements/Button"
import { useState } from "react"

import { SUGGESTION_REASONS, SUGGESTION_TEXT_MAX, type SuggestionReason } from "../reasons"

import { type Sent, useSend } from "./useSend"

export function SuggestionError({ message }: { message: string | null }): React.ReactNode {
  return (
    message && (
      <p role="alert" className="suggestion__error">
        {message}
      </p>
    )
  )
}

function Actions({
  label,
  busy,
  disabled = false,
  error,
  onSubmit,
  onCancel,
}: {
  label: string
  busy: boolean
  disabled?: boolean
  error: string | null
  onSubmit: () => void
  onCancel: () => void
}): React.ReactNode {
  return (
    <>
      <div className="suggestion__actions">
        <Button size="small" margin={false} disabled={busy || disabled} onClick={onSubmit}>
          {busy ? "Sending…" : label}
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
      <SuggestionError message={error} />
    </>
  )
}

/** Raises a suggestion: what the article needs, and a note. */
export function RaiseForm({
  canManage,
  onSuggestion,
  onClose,
}: {
  canManage: boolean
  onSuggestion: (reasons: SuggestionReason[], note: string) => Sent
  onClose: () => void
}): React.ReactNode {
  const [reasons, setReasons] = useState<SuggestionReason[]>([])
  const [note, setNote] = useState("")
  const { busy, error, send } = useSend()

  const toggle = (reason: SuggestionReason): void =>
    setReasons((current) =>
      current.includes(reason) ? current.filter((one) => one !== reason) : [...current, reason],
    )

  const submit = async (): Promise<void> => {
    if (await send(onSuggestion(reasons, note.trim()))) onClose()
  }

  return (
    <div className="suggestion__form">
      <fieldset className="suggestion__reasons">
        <legend>What does it need?</legend>
        {SUGGESTION_REASONS.map(({ value, label }) => (
          <CheckboxInput
            key={value}
            id={`suggestion-reason-${value}`}
            label={label}
            checked={reasons.includes(value)}
            onToggle={() => toggle(value)}
          />
        ))}
      </fieldset>
      <TextareaInput
        path="suggestionNote"
        label="Note"
        rows={2}
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, SUGGESTION_TEXT_MAX))}
      />
      <p className="suggestion__by">
        {canManage ? "Its writers and the other editors" : "The editors and its other writers"} are
        told, and see the note.
      </p>
      <Actions
        label={canManage ? "Send suggestion" : "Ask for help"}
        busy={busy}
        disabled={reasons.length === 0}
        error={error}
        onSubmit={() => void submit()}
        onCancel={onClose}
      />
    </div>
  )
}

/** Answers a suggestion. */
export function MessageForm({
  id,
  label,
  submitLabel,
  required = false,
  onSend,
  onClose,
}: {
  /** Tells apart the text boxes of the suggestions on one page. */
  id: number
  label: string
  submitLabel: string
  required?: boolean
  onSend: (body: string) => Sent
  onClose: () => void
}): React.ReactNode {
  const [body, setBody] = useState("")
  const { busy, error, send } = useSend()

  const submit = async (): Promise<void> => {
    if (await send(onSend(body.trim()))) onClose()
  }

  return (
    <div className="suggestion__form">
      <TextareaInput
        path={`suggestionMessage-${id}`}
        label={label}
        rows={2}
        value={body}
        onChange={(event) => setBody(event.target.value.slice(0, SUGGESTION_TEXT_MAX))}
      />
      <Actions
        label={submitLabel}
        busy={busy}
        disabled={required && !body.trim()}
        error={error}
        onSubmit={() => void submit()}
        onCancel={onClose}
      />
    </div>
  )
}
