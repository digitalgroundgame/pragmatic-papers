"use client"

import { useConfig } from "@payloadcms/ui"
import { useEffect, useState } from "react"

import type { DocRef } from "./readRow"

async function fetchTitle(url: string, field: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { credentials: "include", signal }).catch(() => null)
  if (!response?.ok) return ""
  const doc = (await response.json().catch(() => null)) as Record<string, unknown> | null
  const title = doc?.[field]
  return typeof title === "string" ? title : ""
}

/**
 * The title the admin lists a document under. A form holds only a relationship's id. Undefined
 * until it arrives, and "" for a document that's gone or that the person can't read.
 */
export function useDocTitle(doc: DocRef | undefined): string | undefined {
  const { config, getEntityConfig } = useConfig()
  const [loaded, setLoaded] = useState<{ url: string; title: string }>()
  const field = doc && getEntityConfig({ collectionSlug: doc.relationTo })?.admin?.useAsTitle
  const url =
    doc && field
      ? `${config.routes.api}/${doc.relationTo}/${doc.id}?depth=0&draft=true&select[${field}]=true`
      : undefined

  useEffect(() => {
    if (!url || !field) return
    const controller = new AbortController()
    void fetchTitle(url, field, controller.signal).then((title) => {
      if (!controller.signal.aborted) setLoaded({ url, title })
    })
    return () => controller.abort()
  }, [url, field])

  if (!url) return ""
  return loaded?.url === url ? loaded.title : undefined
}
