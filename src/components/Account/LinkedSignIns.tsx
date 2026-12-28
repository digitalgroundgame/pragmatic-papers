"use client"

import { useSearchParams } from "next/navigation"
import React, { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { ProviderLogo } from "@/plugins/sso/components/ProviderLogo"
import { goToRedirect } from "@/plugins/sso/components/goToRedirect"
import type { LinkedProvider } from "@/plugins/sso/types"

import { SettingsRow } from "./SettingsRow"

/** What the provider's callback puts in `?error=` when a link doesn't take. */
const LINK_ERRORS: Record<string, string> = {
  account_already_linked_to_different_user:
    "That account is already linked to someone else here. They need to disconnect it first.",
  unable_to_link_account: "That provider wouldn't let the account be linked.",
}
const SECTION_ID = "sign-ins"
const LINK_FAILED = "That didn't work. Try again."

/**
 * The accounts the signed-in member signs in with, each with Connect or Disconnect. Their last
 * one can't be disconnected: a member has no password to fall back on.
 */
export const LinkedSignIns: React.FC<{
  apiPath: string
  /** They can sign in without any of these, as staff can. */
  hasPassword?: boolean
  /** Scrolls to the list and focuses it once it loads. */
  arrive?: boolean
}> = ({ apiPath, hasPassword = false, arrive = false }) => {
  const params = useSearchParams()
  const base = `${apiPath}/auth-links`
  const [providers, setProviders] = useState<LinkedProvider[] | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(() => {
    const code = params.get("error")
    return code ? (LINK_ERRORS[code] ?? LINK_FAILED) : null
  })

  // Bumped after a disconnect, to read the list again.
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    void fetch(base, { credentials: "same-origin" })
      .then(async (response) =>
        response.ok ? ((await response.json()) as { providers: LinkedProvider[] }).providers : [],
      )
      .catch(() => [])
      .then((list) => {
        if (!cancelled) setProviders(list)
      })
    return () => {
      cancelled = true
    }
  }, [base, version])

  const loaded = providers !== null
  useEffect(() => {
    if (!loaded || !arrive) return
    const section = document.getElementById(SECTION_ID)
    section?.scrollIntoView()
    section?.focus({ preventScroll: true })
  }, [loaded, arrive])

  if (!providers || providers.length === 0) return null
  const linkedCount = providers.filter(({ linked }) => linked).length

  const connect = async (provider: string) => {
    setPending(provider)
    setError(null)
    if (!(await goToRedirect(`${base}/${provider}?from=site`, { credentials: "same-origin" }))) {
      setError(LINK_FAILED)
      setPending(null)
    }
  }

  const disconnect = async (provider: string) => {
    setPending(provider)
    setError(null)
    const response = await fetch(`${base}/${provider}`, {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => null)
    if (!response) {
      setError(LINK_FAILED)
    } else {
      if (!response.ok) {
        const { message } = (await response.json().catch(() => ({}))) as { message?: string }
        setError(message ?? LINK_FAILED)
      }
      setVersion((n) => n + 1)
    }
    setPending(null)
  }

  // Staff also have a password.
  const keepLast = !hasPassword && linkedCount <= 1

  return (
    <SettingsRow
      id={SECTION_ID}
      title="Sign-ins"
      description="Sign in with any account connected here."
    >
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <ul className="space-y-3">
        {providers.map(({ id, label, linked }) => (
          <li key={id} className="flex items-center gap-3 text-sm">
            <span className="flex size-5 shrink-0 items-center justify-center [&_svg]:size-5">
              <ProviderLogo provider={id} />
            </span>
            <span className="flex-1">
              <span className="font-medium">{label}</span>{" "}
              <span className="text-muted-foreground">{linked ? "Connected" : null}</span>
            </span>
            {linked ? (
              <Button
                variant="outline"
                size="sm"
                disabled={pending !== null || keepLast}
                title={keepLast ? "Connect another account first" : undefined}
                aria-label={`Disconnect ${label}`}
                onClick={() => void disconnect(id)}
              >
                Disconnect
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                disabled={pending !== null}
                aria-label={`Connect ${label}`}
                onClick={() => void connect(id)}
              >
                Connect
              </Button>
            )}
          </li>
        ))}
      </ul>
    </SettingsRow>
  )
}
