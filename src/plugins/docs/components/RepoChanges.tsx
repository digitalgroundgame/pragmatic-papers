"use client"

import { useConfig, useDocumentInfo } from "@payloadcms/ui"
import { useEffect, useState } from "react"

import { RepoChangesNote } from "./RepoChangesNote"

interface Changes {
  since: string
  diff: string
}

/** The repo's changes to a taken-over doc, from its `repo-changes` endpoint; nothing when none. */
export function RepoChanges(): React.ReactNode {
  const { id } = useDocumentInfo()
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const [changes, setChanges] = useState<Changes | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let current = true
    fetch(`${api}/docs/${id}/repo-changes`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { changes?: Changes | null } | null) => {
        if (current) setChanges(body?.changes ?? null)
      })
      // No panel when the changes can't be read; the doc itself is unaffected.
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [api, id])

  if (!changes) return null

  const dismiss = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const response = await fetch(`${api}/docs/${id}/repo-changes/dismiss`, {
      method: "POST",
      credentials: "include",
    }).catch(() => null)
    setBusy(false)
    if (response?.ok) setChanges(null)
    else setError("Couldn't dismiss the changes. Try again.")
  }

  return (
    <RepoChangesNote
      since={changes.since}
      diff={changes.diff}
      busy={busy}
      error={error}
      onDismiss={dismiss}
    />
  )
}
