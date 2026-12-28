"use client"

import React, { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

import { saveAccount } from "./saveAccount"
import { SettingsRow } from "./SettingsRow"

export const NameForm: React.FC<{
  account: AccountSummary
  url: string
  onSaved: (account: AccountSummary) => void
}> = ({ account, url, onSaved }) => {
  const [name, setName] = useState(account.name)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setMessage(null)
    const outcome = await saveAccount(url, { name }, "Your name didn't save. Try again.")
    if (typeof outcome === "string") {
      setMessage({ error: true, text: outcome })
    } else {
      onSaved(outcome)
      setName(outcome.name)
      setMessage({ error: false, text: "Saved." })
    }
    setSaving(false)
  }

  return (
    <SettingsRow
      title="Display name"
      description={
        account.managedInAdmin
          ? "Shown beside your comments, and as your byline."
          : "Shown beside your comments."
      }
    >
      <form className="flex gap-2" onSubmit={(event) => void save(event)}>
        <Input
          aria-label="Display name"
          value={name}
          required
          maxLength={60}
          aria-invalid={message?.error ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={saving || !name.trim() || name.trim() === account.name}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </form>
      {message ? (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "text-destructive text-sm" : "text-muted-foreground text-sm"}
        >
          {message.text}
        </p>
      ) : null}
    </SettingsRow>
  )
}
