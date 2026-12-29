"use client"

import { LogOutIcon } from "lucide-react"
import React, { Suspense, useEffect, useState } from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/ui/link-button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { MyAchievements, MyReading } from "@/plugins/achievements"
import type { MyLikes } from "@/plugins/likes"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { SignInProvider } from "@/plugins/sso/types"

import { CardBackgroundPicker } from "./CardBackgroundPicker"
import type { CardPieces } from "./cardPieces"
import { CardRolePicker } from "./CardRolePicker"
import { DeleteAccount } from "./DeleteAccount"
import { LinkedSignIns } from "./LinkedSignIns"
import { NameForm } from "./NameForm"
import { Newsletter } from "./Newsletter"
import { ReaderCard } from "./ReaderCard"
import { ReadingTab } from "./ReadingTab"
import { SettingsRow } from "./SettingsRow"
import { SignIn } from "./SignIn"
import { useOwn } from "./useOwn"

export interface AccountProps {
  /** Payload's API route. */
  apiPath?: string
  /** The published pieces of readers' cards. */
  pieces?: CardPieces
}

type Load =
  | { state: "loading" }
  | { state: "failed" }
  | { state: "signed-out"; providers: SignInProvider[] }
  | { state: "ready"; account: AccountSummary }

/** Whether the reader is back from connecting a sign-in, which worked or didn't. */
function backFromConnecting(): boolean {
  const params = new URLSearchParams(window.location.search)
  return params.has("linked") || params.has("error")
}

const SignedIn: React.FC<{
  account: AccountSummary
  apiPath: string
  url: string
  pieces?: CardPieces
  onChange: (account: AccountSummary) => void
  onSignOut: () => void
}> = ({ account, apiPath, url, pieces, onChange, onSignOut }) => {
  const reading = useOwn<MyReading>(`${apiPath}/reading/mine`)
  const achievements = useOwn<MyAchievements>(`${apiPath}/achievements/mine`)
  const likes = useOwn<MyLikes>(`${apiPath}/likes/mine`)
  const [toSignIns, setToSignIns] = useState(backFromConnecting)
  const [tab, setTab] = useState(toSignIns ? "settings" : "reading")

  return (
    <>
      <ReaderCard
        account={account}
        reading={reading}
        achievements={achievements}
        pieces={pieces}
        onVerifyEmail={() => {
          setToSignIns(true)
          setTab("settings")
        }}
      />
      <Tabs
        value={tab}
        onValueChange={(value) => {
          setToSignIns(false)
          setTab(String(value))
        }}
        className="space-y-10"
      >
        <div className="relative">
          <TabsList>
            <TabsTrigger value="reading">Reading</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>
          <Button
            variant="ghost"
            size="sm"
            className="absolute right-0 bottom-2"
            onClick={onSignOut}
          >
            <LogOutIcon /> Sign out
          </Button>
        </div>
        <TabsContent value="reading">
          <ReadingTab reading={reading} likes={likes} />
        </TabsContent>
        <TabsContent value="settings">
          <NameForm account={account} url={url} onSaved={onChange} />
          <CardRolePicker account={account} url={url} onChange={onChange} />
          <CardBackgroundPicker account={account} url={url} onChange={onChange} />
          <Newsletter apiPath={apiPath} />
          {/* It reads the link callback's `?error=`, which a static page only has in the browser. */}
          <Suspense fallback={null}>
            <LinkedSignIns
              apiPath={apiPath}
              hasPassword={account.managedInAdmin}
              arrive={toSignIns}
            />
          </Suspense>
          {account.managedInAdmin ? (
            <SettingsRow
              title="Staff account"
              description="Your picture, biography and password are in the admin."
            >
              <LinkButton variant="outline" href="/admin/account">
                Open the admin
              </LinkButton>
            </SettingsRow>
          ) : (
            <DeleteAccount url={url} />
          )}
        </TabsContent>
      </Tabs>
    </>
  )
}

/**
 * The account page's content: who is signed in, read from `/api/account` (never cached, so
 * the page around it can be), as their card, with their reading and their settings under it.
 */
export const Account: React.FC<AccountProps> = ({ apiPath = "/api", pieces }) => {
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

  const signOut = async (staff: boolean) => {
    // Payload's own logout ends a password login too, and the provider session with it.
    await fetch(`${apiPath}${staff ? "/users/logout" : "/auth/sign-out"}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }).catch(() => undefined)
    // The sign-in buttons would show a failed connection's `?error=` as their own.
    window.history.replaceState(null, "", window.location.pathname)
    setLoad({ state: "loading" })
    setReloads((n) => n + 1)
  }

  if (load.state === "ready") {
    const { account } = load
    return (
      <>
        <h1 className="sr-only">Your account</h1>
        <SignedIn
          account={account}
          apiPath={apiPath}
          url={url}
          pieces={pieces}
          onChange={(changed) => setLoad({ state: "ready", account: changed })}
          onSignOut={() => void signOut(account.managedInAdmin)}
        />
      </>
    )
  }
  if (load.state === "loading") {
    return (
      <>
        <h1 className="sr-only">Your account</h1>
        <div role="status" aria-label="Loading your account">
          <Skeleton className="h-96" />
        </div>
      </>
    )
  }
  return (
    <>
      <h1>
        Your account
        <BetaBadge feature="sso" />
      </h1>
      {load.state === "failed" ? (
        <p className="text-muted-foreground text-sm">Your account couldn&apos;t load.</p>
      ) : (
        <section className="max-w-md space-y-3">
          <p>You&apos;re not signed in.</p>
          <SignIn providers={load.providers} apiPath={apiPath} from="/account" />
        </section>
      )}
    </>
  )
}
