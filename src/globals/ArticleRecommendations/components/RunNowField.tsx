"use client"

import { Button, toast } from "@payloadcms/ui"
import React, { useState } from "react"

import { attempt } from "@/utilities/result"

/** Runs the job and returns its id. */
async function runRecommendations(): Promise<string | number | undefined> {
  const res = await fetch("/api/article-recommendations/run", {
    method: "POST",
    credentials: "include",
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { jobId?: string | number }
  return data.jobId
}

export function RunNowField(): React.ReactNode {
  const [loading, setLoading] = useState(false)

  const onClick = async (): Promise<void> => {
    setLoading(true)
    const result = await attempt(runRecommendations)
    if (result.success) {
      toast.success(`Recommendations job ran (id ${result.value ?? "?"}). Refresh to see updates.`)
    } else {
      const err = result.error
      toast.error(`Failed to run: ${err instanceof Error ? err.message : "unknown"}`)
    }
    setLoading(false)
  }

  return (
    <div style={{ marginBottom: "1rem" }}>
      <Button buttonStyle="primary" disabled={loading} onClick={onClick}>
        {loading ? "Running..." : "Run recommendations now"}
      </Button>
    </div>
  )
}
