"use client"

import { useAuth, useConfig, useDocumentInfo } from "@payloadcms/ui"
import { useState } from "react"

import { isEditor } from "@/access/roles"
import type { User } from "@/payload-types"

import { TakeOverNote } from "./TakeOverNote"

/** The take-over note, wired to the doc's `take-over` endpoint. */
export function TakeOver(): React.ReactNode {
  const { id, hasPublishedDoc } = useDocumentInfo()
  const { user } = useAuth<User>()
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const takeOver = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    const response = await fetch(`${api}/docs/${id}/take-over`, {
      method: "POST",
      credentials: "include",
    }).catch(() => null)
    if (response?.ok) {
      // Reloaded so the admin asks again what the user may do with the doc.
      window.location.reload()
      return
    }
    const body = (await response?.json().catch(() => null)) as { error?: string } | null
    setError(body?.error ?? "Couldn't take the doc over. Try again.")
    setBusy(false)
  }

  return (
    <TakeOverNote
      canTakeOver={isEditor(user)}
      // The sync publishes every doc the repo still has.
      dropped={!hasPublishedDoc}
      busy={busy}
      error={error}
      onTakeOver={takeOver}
    />
  )
}
