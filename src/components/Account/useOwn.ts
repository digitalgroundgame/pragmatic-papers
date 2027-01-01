"use client"

import { useEffect, useState } from "react"

/** Something of the signed-in reader's from the API, or null when there's none to show. */
export async function readOwn<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { credentials: "same-origin" }).catch(() => null)
  if (!response?.ok) return null
  return (await response.json().catch(() => null)) as T | null
}

/**
 * Something of the signed-in reader's from the API: undefined while it loads, and null when
 * there's none to show (its feature is switched off, or the request failed). No URL asks for
 * nothing, and is null too.
 */
export function useOwn<T>(url: string | null): T | null | undefined {
  const [value, setValue] = useState<T | null | undefined>(undefined)

  useEffect(() => {
    if (url === null) return
    let cancelled = false
    void readOwn<T>(url).then((answer) => {
      if (!cancelled) setValue(answer)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  return url === null ? null : value
}
