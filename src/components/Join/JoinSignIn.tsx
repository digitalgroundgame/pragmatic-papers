"use client"

import React, { useEffect, useState } from "react"

import { SignIn } from "@/components/Account/SignIn"
import { LinkButton } from "@/components/ui/link-button"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { SignInProvider } from "@/plugins/sso/types"

type Load =
  | { state: "loading" }
  | { state: "failed" }
  | { state: "signed-out"; providers: SignInProvider[] }
  | { state: "signed-in"; name: string }

async function askWhoIsSignedIn(url: string): Promise<Load> {
  const response = await fetch(url, { credentials: "same-origin" })
  if (response.status === 401) {
    const { providers = [] } = (await response.json()) as Partial<SignedOutAccount>
    return { state: "signed-out", providers }
  }
  if (!response.ok) return { state: "failed" }
  return { state: "signed-in", name: ((await response.json()) as AccountSummary).name }
}

/**
 * The sign-in buttons, or a link to the account for someone already signed in. The page
 * around it is one cached copy for everyone, so the browser asks who is reading.
 */
export const JoinSignIn: React.FC<{ apiPath?: string }> = ({ apiPath = "/api" }) => {
  const [load, setLoad] = useState<Load>({ state: "loading" })

  useEffect(() => {
    let cancelled = false
    askWhoIsSignedIn(`${apiPath}/account`)
      .catch((): Load => ({ state: "failed" }))
      .then((answer) => {
        if (!cancelled) setLoad(answer)
      })
    return () => {
      cancelled = true
    }
  }, [apiPath])

  if (load.state === "loading") {
    return (
      // As tall as three buttons, so the page doesn't jump when they arrive.
      <p className="text-muted-foreground min-h-34 text-sm" aria-live="polite">
        Loading sign-in…
      </p>
    )
  }
  if (load.state === "failed" || (load.state === "signed-out" && load.providers.length === 0)) {
    return <p className="text-muted-foreground text-sm">Sign-in isn&apos;t available right now.</p>
  }
  if (load.state === "signed-out") {
    return <SignIn providers={load.providers} apiPath={apiPath} from="/join" />
  }
  return (
    <div className="space-y-3">
      <p>
        You&apos;re signed in as <span className="font-semibold">{load.name}</span>.
      </p>
      <LinkButton variant="outline" size="lg" className="h-10 w-full" href="/account">
        Go to your account
      </LinkButton>
    </div>
  )
}
