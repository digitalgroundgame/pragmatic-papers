"use client"

import { useConfig, useDocumentInfo } from "@payloadcms/ui"
import { useEffect, useState } from "react"

import { RepoChangesNote } from "./RepoChangesNote"

interface Changes {
  since: string
  diff: string
}

/** A doc's repo changes; null when there are none, or they can't be read (no panel then). */
async function loadChanges(api: string, id: number | string): Promise<Changes | null> {
  const response = await fetch(`${api}/docs/${id}/repo-changes`, {
    credentials: "include",
  }).catch(() => null)
  const body = (await response?.json().catch(() => null)) as { changes?: Changes | null } | null
  return response?.ok ? (body?.changes ?? null) : null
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
    void loadChanges(api, id).then((loaded) => {
      if (current) setChanges(loaded)
    })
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ diff: changes.diff }),
    }).catch(() => null)
    setBusy(false)
    if (response?.ok) {
      setChanges(null)
    } else if (response?.status === 409) {
      // A deploy changed them since this page loaded: show the newer diff to read first.
      setChanges(await loadChanges(api, id!))
      setError("The repo changed this doc again. Check the changes above, then dismiss.")
    } else {
      setError("Couldn't dismiss the changes. Try again.")
    }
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
