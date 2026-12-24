"use client"

import React, { useState } from "react"

import { ProviderSignInButton } from "@/components/ProviderSignInButton"
import { SIGN_IN_FAILED, signInErrorMessage } from "@/components/ProviderSignInButton/signInErrors"
import { goToRedirect } from "@/plugins/sso/components/goToRedirect"
import type { SignInProvider } from "@/plugins/sso/types"

/**
 * Sign-in buttons for someone signed out. A first sign-in makes a member account. Render it
 * only in the browser, once the reader is known to be signed out: it reads the page's URL.
 */
export const SignIn: React.FC<{
  providers: SignInProvider[]
  apiPath: string
  /** The page the buttons are on, where a sign-in that didn't work comes back to. */
  from: string
  /** Where signing in leads. Default `/account`. */
  to?: string
}> = ({ providers, apiPath, from, to = "/account" }) => {
  const [error, setError] = useState<string | null>(() => {
    const code = new URLSearchParams(window.location.search).get("error")
    return code ? signInErrorMessage(code) : null
  })
  const signIn = async (provider: string) => {
    setError(null)
    const redirected = await goToRedirect(`${apiPath}/auth/sign-in/social`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        requestSignUp: true,
        callbackURL: to,
        errorCallbackURL: from,
      }),
    })
    if (!redirected) setError(SIGN_IN_FAILED)
  }
  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="grid w-full max-w-xs gap-2">
        {providers.map(({ id, label }) => (
          <ProviderSignInButton
            key={id}
            provider={id}
            label={label}
            onClick={() => void signIn(id)}
          />
        ))}
      </div>
    </div>
  )
}
