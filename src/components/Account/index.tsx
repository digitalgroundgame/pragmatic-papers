"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import React, { Suspense, useEffect, useState } from "react"

import { ProviderSignInButton } from "@/components/ProviderSignInButton"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { goToRedirect } from "@/plugins/sso/components/goToRedirect"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { SignInProvider } from "@/plugins/sso/types"

import { Achievements } from "./Achievements"
import { ReadingStats } from "./ReadingStats"
import { LinkedSignIns } from "./LinkedSignIns"

export interface AccountProps {
  /** Payload's API route. */
  apiPath?: string
}

type Load =
  | { state: "loading" }
  | { state: "failed" }
  | { state: "signed-out"; providers: SignInProvider[] }
  | { state: "ready"; account: AccountSummary }

const SIGN_IN_FAILED = "Sign-in didn't complete. Try again."

/** Sign-in buttons for someone signed out. A first sign-in makes a member account. */
const SignIn: React.FC<{ providers: SignInProvider[]; apiPath: string }> = ({
  providers,
  apiPath,
}) => {
  const [error, setError] = useState<string | null>(null)
  const signIn = async (provider: string) => {
    setError(null)
    const redirected = await goToRedirect(`${apiPath}/auth/sign-in/social`, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        requestSignUp: true,
        callbackURL: "/account",
        errorCallbackURL: "/account",
      }),
    })
    if (!redirected) setError(SIGN_IN_FAILED)
  }
  return (
    <section className="space-y-3">
      <p>You&apos;re not signed in.</p>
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
    </section>
  )
}

const NAME_NOT_SAVED = "Your name didn't save. Try again."

/** Renames the member; returns their saved account, or the message to show. */
async function saveName(url: string, name: string): Promise<AccountSummary | string> {
  const response = await fetch(url, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  }).catch(() => null)
  if (!response) return NAME_NOT_SAVED
  const result = (await response.json().catch(() => null)) as
    (Partial<AccountSummary> & { message?: string }) | null
  if (!result) return NAME_NOT_SAVED
  if (!response.ok) return result.message ?? NAME_NOT_SAVED
  return result as AccountSummary
}

const NameForm: React.FC<{
  name: string
  url: string
  onSaved: (account: AccountSummary) => void
}> = ({ name: saved, url, onSaved }) => {
  const [name, setName] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setMessage(null)
    const outcome = await saveName(url, name)
    if (typeof outcome === "string") {
      setMessage({ error: true, text: outcome })
    } else {
      onSaved(outcome)
      setName(outcome.name ?? name)
      setMessage({ error: false, text: "Saved." })
    }
    setSaving(false)
  }

  return (
    <form className="space-y-2" onSubmit={(event) => void save(event)}>
      <Label htmlFor="account-name">Display name</Label>
      <p id="account-name-hint" className="text-muted-foreground text-sm">
        Shown beside your comments.
      </p>
      <div className="flex gap-2">
        <Input
          id="account-name"
          value={name}
          required
          maxLength={60}
          aria-describedby="account-name-hint"
          aria-invalid={message?.error ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" disabled={saving || !name.trim() || name.trim() === saved}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
      {message ? (
        <p
          role={message.error ? "alert" : "status"}
          className={message.error ? "text-destructive text-sm" : "text-muted-foreground text-sm"}
        >
          {message.text}
        </p>
      ) : null}
    </form>
  )
}

const DeleteAccount: React.FC<{ url: string }> = ({ url }) => {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = async () => {
    setDeleting(true)
    setError(null)
    const response = await fetch(url, { method: "DELETE", credentials: "same-origin" }).catch(
      () => null,
    )
    if (response?.ok) {
      router.push("/")
    } else {
      setError("Your account wasn't deleted. Try again.")
      setDeleting(false)
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="delete-account-heading">
      <h2 id="delete-account-heading" className="text-lg font-semibold">
        Delete your account
      </h2>
      <p className="text-muted-foreground text-sm">
        Your account, your sign-ins and the words of your comments are deleted for good. Replies
        other people wrote to you stay, under a note that the comment was removed.
      </p>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {confirming ? (
        <div className="flex gap-2">
          <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
            {deleting ? "Deleting…" : "Yes, delete my account"}
          </Button>
          <Button variant="ghost" disabled={deleting} onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setConfirming(true)}>
          Delete account
        </Button>
      )}
    </section>
  )
}

/**
 * Asks a member with no email address (a Destiny.gg sign-up) to connect a provider that
 * verifies one, which earns them the Email verified achievement.
 */
const VerifyEmailNudge: React.FC = () => (
  <Card size="sm" role="region" aria-labelledby="verify-email-heading">
    <CardHeader>
      <CardTitle>
        <h2 id="verify-email-heading" className="text-lg font-semibold">
          Verify your email
        </h2>
      </CardTitle>
      <CardDescription>
        Your account has no email address yet. Connect Google or Discord to add the one they&apos;ve
        verified, and earn the Email verified achievement.
      </CardDescription>
    </CardHeader>
    <CardContent>
      <a href="#sign-ins" className={buttonVariants({ size: "sm" })}>
        Connect an account
      </a>
    </CardContent>
  </Card>
)

/**
 * The account page's content: who is signed in, read from `/api/account` (never cached, so
 * the page around it can be), with their name, sign-ins, sign out and, for members, delete.
 */
export const Account: React.FC<AccountProps> = ({ apiPath = "/api" }) => {
  const [load, setLoad] = useState<Load>({ state: "loading" })
  // Bumped to ask again after signing out, whose answer has the ways to sign back in.
  const [reloads, setReloads] = useState(0)
  const url = `${apiPath}/account`

  useEffect(() => {
    let cancelled = false
    fetch(url, { credentials: "same-origin" })
      .then(async (response) => {
        if (cancelled) return
        if (response.status === 401) {
          const { providers = [] } = (await response.json()) as Partial<SignedOutAccount>
          return setLoad({ state: "signed-out", providers })
        }
        if (!response.ok) throw new Error(String(response.status))
        setLoad({ state: "ready", account: (await response.json()) as AccountSummary })
      })
      .catch(() => {
        if (!cancelled) setLoad({ state: "failed" })
      })
    return () => {
      cancelled = true
    }
  }, [url, reloads])

  const signOut = async () => {
    await fetch(`${apiPath}/auth/sign-out`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined)
    setLoad({ state: "loading" })
    setReloads((n) => n + 1)
  }

  if (load.state === "loading") {
    return (
      <p className="text-muted-foreground text-sm" aria-live="polite">
        Loading your account…
      </p>
    )
  }
  if (load.state === "failed") {
    return <p className="text-muted-foreground text-sm">Your account couldn&apos;t load.</p>
  }
  if (load.state === "signed-out") return <SignIn providers={load.providers} apiPath={apiPath} />

  const { account } = load
  return (
    <div className="space-y-10">
      <p className="text-sm">
        Signed in as <span className="font-semibold">{account.name}</span>
        {account.email ? (
          <span className="text-muted-foreground"> ({account.email})</span>
        ) : null}.{" "}
        <Button variant="link" className="h-auto p-0" onClick={() => void signOut()}>
          Sign out
        </Button>
      </p>
      {account.managedInAdmin ? (
        <p className="text-sm">
          Staff accounts are managed in the admin:{" "}
          <Link href="/admin/account" className="underline underline-offset-4">
            open your account there
          </Link>
          .
        </p>
      ) : (
        <>
          {account.email ? null : <VerifyEmailNudge />}
          <NameForm
            name={account.name}
            url={url}
            onSaved={(saved) => setLoad({ state: "ready", account: saved })}
          />
          <Achievements apiPath={apiPath} />
          <ReadingStats apiPath={apiPath} />
          {/* It reads the link callback's `?error=`, which a static page only has in the browser. */}
          <Suspense fallback={null}>
            <LinkedSignIns apiPath={apiPath} />
          </Suspense>
          <DeleteAccount url={url} />
        </>
      )}
    </div>
  )
}
