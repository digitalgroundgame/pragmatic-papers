"use client"

import React, { useEffect, useRef } from "react"

import { NARRATION_HEARD_EVENT } from "@/components/NarrationPlayer/events"
import { READING_PATH } from "@/plugins/achievements/reading/constants"
import { localDay } from "@/plugins/achievements/reading/days"
import { DEFAULT_SIGNED_IN_COOKIE } from "@/plugins/sso/constants"
import { hasSignedInCookie } from "@/plugins/sso/signedInCookie"

/** How long a reader has to stay on an article, visible, for it to count as read. */
export const READ_AFTER_MS = 2 * 60 * 1000

/** The day this browser last reported a visit, so it reports one a day. */
export const VISIT_KEY = "pp-visit-day"

export interface ReadingBeaconProps {
  /** On an article: report it read once the reader reaches its end, stays a while or hears it. */
  articleId?: number
  /** Payload's API route. */
  apiPath?: string
  /** The cookie sign-in sets for the page to read. */
  signedInCookie?: string
}

function storedDay(): string | null {
  try {
    return localStorage.getItem(VISIT_KEY)
  } catch {
    return null
  }
}

function storeDay(day: string): void {
  try {
    localStorage.setItem(VISIT_KEY, day)
  } catch {
    // Storage blocked: the server ignores a second visit on the same day anyway.
  }
}

/**
 * Counts one view of an article in the site's own view count, for every reader: one request
 * to our own API, with no cookie and nothing about the reader. Ad blockers stop the trackers
 * they know, like Google Analytics, but not a site's own endpoints, so this counts readers GA
 * can't. `keepalive` lets it survive the reader leaving at once. Not `sendBeacon`, which
 * always sends the site's cookies.
 */
function sendView(apiPath: string, articleId: number): void {
  const url = `${apiPath}/articles/${articleId}/view`
  // A count that doesn't arrive isn't worth troubling the reader about.
  void fetch(url, { method: "POST", keepalive: true, credentials: "omit" }).catch(() => null)
}

/**
 * The site's one reading tracker. On an article it counts the view for everyone (`sendView`).
 * For a signed-in reader it also tells the site they visited today, and, on an article, that
 * they read it, and whether they reached its end or heard its narration. Pages are one cached
 * copy for everyone, so this is the browser's job. Readers who aren't signed in send the view and
 * nothing else, with no cookie. A 401 means the session ended, so it drops the sign-in cookie and
 * stops asking.
 */
export const ReadingBeacon: React.FC<ReadingBeaconProps> = ({
  articleId,
  apiPath = "/api",
  signedInCookie = DEFAULT_SIGNED_IN_COOKIE,
}) => {
  const end = useRef<HTMLSpanElement>(null)
  const viewed = useRef<number | null>(null)

  useEffect(() => {
    if (articleId === undefined || viewed.current === articleId) return
    viewed.current = articleId
    sendView(apiPath, articleId)
  }, [articleId, apiPath])

  useEffect(() => {
    if (!hasSignedInCookie(signedInCookie)) return

    const send = (body: Record<string, unknown>): void => {
      const day = localDay()
      fetch(`${apiPath}${READING_PATH}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ day, ...body }),
        keepalive: true,
      })
        .then((response) => {
          // A visit the server took, or turned away for good (switched off, a bad day), counts
          // for the day: a failed one (offline, 5xx) is tried again on the next page.
          if (response.status < 500) storeDay(day)
          if (response.status === 401) {
            document.cookie = `${signedInCookie}=; Path=/; Max-Age=0; SameSite=Lax`
          }
        })
        .catch(() => undefined)
    }

    if (articleId === undefined) {
      if (storedDay() !== localDay()) send({})
      return
    }

    const read = (how: { finished?: true; listened?: true } = {}): void =>
      send({ article: articleId, hour: new Date().getHours(), ...how })

    let stopClock = (): void => undefined

    // Reaching the end of the article counts, and is reported even after the time spent on it was.
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting)) return
            observer?.disconnect()
            stopClock()
            read({ finished: true })
          })
    if (observer && end.current) observer.observe(end.current)

    // So does staying on it: two minutes while the tab is in view.
    let shown = document.visibilityState === "visible" ? Date.now() : null
    let spent = 0
    const tick = window.setInterval(() => {
      if (shown === null || spent + (Date.now() - shown) < READ_AFTER_MS) return
      stopClock()
      read()
    }, 5000)
    const onVisibility = (): void => {
      if (document.visibilityState === "visible") {
        if (shown === null) shown = Date.now()
      } else if (shown !== null) {
        spent += Date.now() - shown
        shown = null
      }
    }
    document.addEventListener("visibilitychange", onVisibility)

    stopClock = () => {
      window.clearInterval(tick)
      document.removeEventListener("visibilitychange", onVisibility)
    }

    // And hearing its narration, which may play with the tab out of view.
    const onHeard = (): void => read({ listened: true })
    document.addEventListener(NARRATION_HEARD_EVENT, onHeard, { once: true })

    return () => {
      observer?.disconnect()
      stopClock()
      document.removeEventListener(NARRATION_HEARD_EVENT, onHeard)
    }
  }, [articleId, apiPath, signedInCookie])

  // Out of the flow, so the article's spacing doesn't change, but still where the text ends.
  return articleId === undefined ? null : (
    <span ref={end} aria-hidden="true" className="pointer-events-none absolute h-px w-px" />
  )
}
