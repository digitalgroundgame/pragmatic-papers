"use client"

import { LogOutIcon } from "lucide-react"
import React, { Suspense, useEffect, useState } from "react"

import { BetaBadge } from "@/components/BetaBadge"
import { Button } from "@/components/ui/button"
import { LinkButton } from "@/components/ui/link-button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { MyCard } from "@/endpoints/readerCard"
import type { MyAchievements, MyReading, NextGoals } from "@/plugins/achievements"
import type { MyLikes } from "@/plugins/likes"
import type { AccountSummary, SignedOutAccount } from "@/plugins/sso/endpoints/account"
import type { SignInProvider } from "@/plugins/sso/types"

import { AccountSummary as PlainSummary } from "./AccountSummary"
import { CardBackgroundPicker } from "./CardBackgroundPicker"
import { CardDesigner } from "./CardDesigner"
import { cardHitBoxes } from "./CardHitBoxes"
import { cardParts } from "./cardParts"
import type { CardPieces } from "./cardPieces"
import { CardRoleBox, CardRolePicker } from "./CardRolePicker"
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
  /** Whether readers have a card, and can design it. */
  cards?: boolean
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
  cards: boolean
  onChange: (account: AccountSummary) => void
  onSignOut: () => void
}> = ({ account, apiPath, url, pieces, cards, onChange, onSignOut }) => {
  const reading = useOwn<MyReading>(`${apiPath}/reading/mine`)
  const next = useOwn<NextGoals>(`${apiPath}/achievements/next`)
  // After `next`, which awards what an edit to an article or a volume has completed.
  const held = useOwn<MyAchievements>(next === undefined ? null : `${apiPath}/achievements/mine`)
  const achievements = next === undefined ? undefined : held
  const likes = useOwn<MyLikes>(`${apiPath}/likes/mine`)
  const cardUrl = `${apiPath}/card/mine`
  const loadedCard = useOwn<MyCard>(cards ? cardUrl : null)
  const [savedCard, setSavedCard] = useState<MyCard | null>(null)
  const card = savedCard ?? loadedCard
  // Kept here, so it's still there after a look at another tab.
  const [draft, setDraft] = useState<MyCard | null>(null)
  const [toSignIns, setToSignIns] = useState(backFromConnecting)
  const [tab, setTab] = useState(toSignIns ? "settings" : "reading")

  const openPieces = useOwn<CardPieces>(cards && tab === "design" ? `${apiPath}/card/pieces` : null)
  const design = (draft ?? card)?.design ?? null
  const parts =
    openPieces &&
    cardParts(
      design,
      openPieces,
      {
        name: account.name,
        image: account.image,
        reading,
        achievements: achievements?.achievements,
        pieces,
      },
      (changed) => setDraft({ design: changed, pieces: openPieces }),
    )
  const shown = (tab === "design" && draft) || card
  const verifyEmail = () => {
    setToSignIns(true)
    setTab("settings")
  }

  return (
    <>
      {!cards ? (
        <PlainSummary
          account={account}
          reading={reading}
          achievements={achievements}
          onVerifyEmail={verifyEmail}
        />
      ) : card === undefined ? (
        // Their background would show first, and change under them.
        <Skeleton className="h-96" />
      ) : (
        <ReaderCard
          account={account}
          reading={reading}
          achievements={achievements}
          design={shown?.design ?? undefined}
          hitBoxes={
            parts && openPieces
              ? {
                  ...cardHitBoxes(design, openPieces, parts),
                  role: <CardRoleBox account={account} url={url} onChange={onChange} />,
                }
              : undefined
          }
          pieces={{ ...pieces, ...shown?.pieces }}
          onVerifyEmail={verifyEmail}
        />
      )}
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
            {card ? <TabsTrigger value="design">Design</TabsTrigger> : null}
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
          <ReadingTab
            reading={reading}
            goals={next && next.goals}
            likes={likes}
            achievements={achievements}
            cards={cards}
            pieces={pieces}
          />
        </TabsContent>
        {card ? (
          <TabsContent value="design">
            <CardDesigner
              apiPath={apiPath}
              card={card}
              draft={draft}
              parts={openPieces === null ? false : parts}
              onUndo={() => setDraft(null)}
              onSaved={(saved) => {
                setSavedCard(saved)
                setDraft(null)
              }}
            />
          </TabsContent>
        ) : null}
        <TabsContent value="settings">
          <NameForm account={account} url={url} onSaved={onChange} />
          {cards ? <CardRolePicker account={account} url={url} onChange={onChange} /> : null}
          {!cards || card?.design ? null : (
            <CardBackgroundPicker account={account} url={url} onChange={onChange} />
          )}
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
 * the page around it can be), as their card, or in plain text while cards are switched off, with
 * their reading and their settings under it.
 */
export const Account: React.FC<AccountProps> = ({ apiPath = "/api", pieces, cards = false }) => {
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
        {cards ? <h1 className="sr-only">Your account</h1> : null}
        <SignedIn
          account={account}
          apiPath={apiPath}
          url={url}
          pieces={pieces}
          cards={cards}
          onChange={(changed) => setLoad({ state: "ready", account: changed })}
          onSignOut={() => void signOut(account.managedInAdmin)}
        />
      </>
    )
  }
  if (load.state === "loading") {
    return (
      <>
        <h1 className={cards ? "sr-only" : undefined}>Your account</h1>
        <div role="status" aria-label="Loading your account">
          <Skeleton className={cards ? "h-96" : "h-48"} />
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
