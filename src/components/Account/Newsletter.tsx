"use client"

import React, { useEffect, useId, useState } from "react"

import { rememberSubscribed } from "@/components/NewsletterPopup/memory"
import { Switch } from "@/components/ui/switch"
import type { NewsletterSubscription } from "@/endpoints/newsletter/subscription"

import { SettingsRow } from "./SettingsRow"

export interface NewsletterProps {
  /** Payload's API route. */
  apiPath?: string
}

type Load =
  | { state: "loading" }
  // This site has no mailing list, as on a PR preview.
  | { state: "off" }
  | { state: "failed" }
  | { state: "ready"; subscription: NewsletterSubscription }

const NOT_SAVED = "That didn't work. Try again."

async function read(url: string): Promise<Load> {
  const response = await fetch(url, { credentials: "same-origin" }).catch(() => null)
  if (response?.status === 404) return { state: "off" }
  if (!response?.ok) return { state: "failed" }
  return { state: "ready", subscription: (await response.json()) as NewsletterSubscription }
}

/** Starts or stops the subscription; returns where it stands, or the message to show. */
async function change(
  url: string,
  method: "POST" | "DELETE",
): Promise<NewsletterSubscription | string> {
  const response = await fetch(url, { method, credentials: "same-origin" }).catch(() => null)
  const body = (await response?.json().catch(() => null)) as
    (NewsletterSubscription & { message?: string }) | null | undefined
  if (!response?.ok || !body) return body?.message ?? NOT_SAVED
  return body
}

function describe({ email, status }: NewsletterSubscription): string {
  if (!email) {
    return "Your account has no email address yet. Connect Google or Discord below, then subscribe here."
  }
  switch (status) {
    case "subscribed":
      return `Sent to ${email}.`
    case "pending":
      return `Almost there: confirm from the email we sent to ${email}.`
    case "blocked":
      return `We can't send email to ${email}. It was unsubscribed from all our email, or earlier messages bounced or were marked as spam.`
    case "none":
      return `Turn it on to get it at ${email}.`
  }
}

/**
 * The signed-in reader's newsletter, from `/api/newsletter/subscription`: whether they get it, and
 * a switch to change that.
 */
export const Newsletter: React.FC<NewsletterProps> = ({ apiPath = "/api" }) => {
  const url = `${apiPath}/newsletter/subscription`
  const [load, setLoad] = useState<Load>({ state: "loading" })
  const labelId = useId()
  const statusId = useId()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void read(url).then((answer) => {
      if (!cancelled) setLoad(answer)
    })
    return () => {
      cancelled = true
    }
  }, [url])

  if (load.state === "loading" || load.state === "off") return null

  const save = async (method: "POST" | "DELETE") => {
    setSaving(true)
    setError(null)
    const outcome = await change(url, method)
    if (typeof outcome === "string") {
      setError(outcome)
    } else {
      setLoad({ state: "ready", subscription: outcome })
      if (method === "POST" && outcome.status !== "blocked") rememberSubscribed()
    }
    setSaving(false)
  }

  const subscription = load.state === "ready" ? load.subscription : null

  return (
    <SettingsRow title="Newsletter" description="Deleting your account doesn't unsubscribe you.">
      <div className="flex items-center justify-between gap-4 text-sm">
        <div>
          <p id={labelId} className="font-medium">
            One article a day
          </p>
          <p id={statusId} className="text-muted-foreground" role="status">
            {subscription ? describe(subscription) : "Your subscription couldn't load."}
          </p>
        </div>
        {subscription?.email && subscription.status !== "blocked" ? (
          <Switch
            aria-labelledby={labelId}
            aria-describedby={statusId}
            checked={subscription.status === "subscribed"}
            disabled={saving}
            onCheckedChange={(on) => void save(on ? "POST" : "DELETE")}
          />
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </SettingsRow>
  )
}
