"use client"

import { Button, toast, useDocumentInfo } from "@payloadcms/ui"
import React, { useState } from "react"

import { attempt } from "@/utilities/result"

/** Schedules the volume's campaigns and says what changed. */
async function scheduleNewsletter(id: number | string): Promise<string> {
  const res = await fetch(`/api/volumes/${id}/schedule-newsletter`, {
    method: "POST",
    credentials: "include",
  })
  const data = (await res.json().catch(() => ({}))) as {
    created?: number
    updated?: number
    alreadySent?: number
    error?: string
  }
  if (!res.ok) {
    throw new Error(data.error ?? `HTTP ${res.status}`)
  }
  const created = data.created ?? 0
  const updated = data.updated ?? 0
  const parts: string[] = []
  if (created > 0) parts.push(`scheduled ${created} new`)
  if (updated > 0) parts.push(`updated ${updated}`)
  if (data.alreadySent) parts.push(`left ${data.alreadySent} already sent or sending`)
  return parts.length > 0 ? parts.join(", ") : "no changes — all campaigns are up to date"
}

export function ScheduleNewsletterButton(): React.ReactNode {
  const { id } = useDocumentInfo()
  const [loading, setLoading] = useState(false)

  // No ID → unsaved Volume → can't schedule yet.
  if (!id) {
    return (
      <div style={{ marginBottom: "1rem" }}>
        <Button buttonStyle="secondary" disabled>
          Schedule newsletter (save first)
        </Button>
      </div>
    )
  }

  const onClick = async (): Promise<void> => {
    setLoading(true)
    const result = await attempt(() => scheduleNewsletter(id))
    if (result.success) {
      toast.success(`Newsletter: ${result.value}.`)
    } else {
      const err = result.error
      toast.error(
        `Could not schedule newsletter: ${err instanceof Error ? err.message : "unknown"}`,
      )
    }
    setLoading(false)
  }

  return (
    <div style={{ marginBottom: "1rem" }}>
      <Button buttonStyle="primary" disabled={loading} onClick={onClick}>
        {loading ? "Scheduling..." : "Schedule newsletter campaigns"}
      </Button>
    </div>
  )
}
