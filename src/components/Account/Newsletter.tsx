"use client"

import React, { useEffect, useState } from "react"

import { rememberSubscribed } from "@/components/NewsletterPopup/memory"
import { Button } from "@/components/ui/button"
import type { NewsletterSubscription } from "@/endpoints/newsletter/subscription"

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
      return `One article a day goes to ${email}. Deleting your account doesn't unsubscribe you.`
    case "pending":
      return `Almost there: confirm from the email we sent to ${email}.`
    case "blocked":
      return `We can't send email to ${email}. It was unsubscribed from all our email, or earlier messages bounced or were marked as spam.`
    case "none":
      return `Get one article a day at ${email}.`
  }
}

/**
 * The signed-in reader's newsletter, from `/api/newsletter/subscription`: whether they get it, and
 * a button to change that.
 */
export const Newsletter: React.FC<NewsletterProps> = ({ apiPath = "/api" }) => {
  const url = `${apiPath}/newsletter/subscription`
  const [load, setLoad] = useState<Load>({ state: "loading" })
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
  const subscribed = subscription?.status === "subscribed"

  return (
    <section className="space-y-3" aria-labelledby="newsletter-heading">
      <h2 id="newsletter-heading" className="text-lg font-semibold">
        Newsletter
      </h2>
      <p className="text-muted-foreground text-sm" role="status">
        {subscription ? describe(subscription) : "Your subscription couldn't load."}
      </p>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {subscription?.email && subscription.status !== "blocked" ? (
        <Button
          variant={subscribed ? "outline" : "default"}
          disabled={saving}
          onClick={() => void save(subscribed ? "DELETE" : "POST")}
        >
          {saving ? "Saving…" : subscribed ? "Unsubscribe" : "Subscribe"}
        </Button>
      ) : null}
    </section>
  )
}
