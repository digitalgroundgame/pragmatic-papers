import { useState } from "react"

/** What came of a request: null, or why it was refused. */
export type Sent = Promise<string | null>

/** Runs one request at a time and keeps why the last one failed. Resolves to whether it worked. */
export function useSend(): {
  busy: boolean
  error: string | null
  send: (request: Sent) => Promise<boolean>
} {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (request: Sent): Promise<boolean> => {
    setBusy(true)
    setError(null)
    const refused = await request
    setBusy(false)
    setError(refused)
    return refused === null
  }

  return { busy, error, send }
}
