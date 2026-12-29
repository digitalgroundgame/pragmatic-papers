"use client"

import { Mail } from "lucide-react"
import React, { useEffect, useState } from "react"

import { SignIn } from "@/components/Account/SignIn"
import { articleToReturnTo, signInToLike } from "@/components/LikeButton/signInPath"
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

/** The admin's sign-in form. Only staff have a password; a reader's account has none. */
export const EmailSignIn: React.FC = () => (
  <div className="space-y-2">
    <LinkButton
      variant="outline"
      size="lg"
      className="relative h-10 w-full px-11"
      href="/admin/login"
    >
      <Mail aria-hidden="true" className="absolute left-4 size-5" />
      Continue with email
    </LinkButton>
    <p className="text-muted-foreground text-center text-xs">For staff accounts</p>
  </div>
)

const SignInOptions: React.FC<{ load: Load; apiPath: string }> = ({ load, apiPath }) => {
  if (load.state === "loading") {
    return (
      <p className="text-muted-foreground text-sm" aria-live="polite">
        Loading sign-in…
      </p>
    )
  }
  // Only the browser gets this far, so the prerendered page never reads its URL.
  const article = articleToReturnTo(window.location.search)
  if (load.state !== "signed-in") {
    return (
      <div className="space-y-4">
        {load.state === "signed-out" && load.providers.length > 0 ? (
          <SignIn
            providers={load.providers}
            apiPath={apiPath}
            from={article ? signInToLike(article.slug) : "/join"}
            to={article?.path}
          />
        ) : (
          <p className="text-muted-foreground text-sm">Sign-in isn&apos;t available right now.</p>
        )}
        <div className="text-muted-foreground flex items-center gap-3 text-sm">
          <span className="bg-border h-px flex-1" />
          or
          <span className="bg-border h-px flex-1" />
        </div>
        <EmailSignIn />
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <p>
        You&apos;re signed in as <span className="font-semibold">{load.name}</span>.
      </p>
      <LinkButton
        variant="outline"
        size="lg"
        className="h-10 w-full"
        href={article?.path ?? "/account"}
      >
        {article ? "Back to the article" : "Go to your account"}
      </LinkButton>
    </div>
  )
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

  return (
    // As tall as three buttons and the email link, whatever the answer: the page is centered
    // around this, so any change in height moves all of it.
    <div className="min-h-63">
      <SignInOptions load={load} apiPath={apiPath} />
    </div>
  )
}
