"use client"

import { useConfig } from "@payloadcms/ui"
import { useState } from "react"

import type { ArticleFlag } from "@/payload-types"

import type { FlagPerson } from "../people"
import { ARTICLE_FLAGS_SLUG, type FlagReason } from "../reasons"
import { FlagNote, type OpenFlag } from "./FlagNote"

type Saved = { doc: ArticleFlag; error?: undefined } | { doc?: undefined; error: string }

async function save(url: string, method: "POST" | "PATCH", body: object): Promise<Saved> {
  const response = await fetch(url, {
    method,
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null)
  const result = (await response?.json().catch(() => null)) as {
    doc?: ArticleFlag
    errors?: { message?: string }[]
  } | null
  if (response?.ok && result?.doc) return { doc: result.doc }
  return { error: result?.errors?.[0]?.message ?? "Couldn't save that. Try again." }
}

/** The flag note, wired to the flags collection's API. */
export function ArticleFlagPanel({
  articleId,
  canManage,
  viewer,
  initialFlag,
}: {
  articleId: number | string
  canManage: boolean
  /** Whoever is looking, for the card of what they just said. */
  viewer: FlagPerson | null
  initialFlag: OpenFlag | null
}): React.ReactNode {
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const [flag, setFlag] = useState(initialFlag)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const url = `${api}/${ARTICLE_FLAGS_SLUG}`

  const run = async (request: Promise<Saved>, next: (doc: ArticleFlag) => OpenFlag | null) => {
    setBusy(true)
    setError(null)
    const saved = await request
    setBusy(false)
    if (saved.doc) setFlag(next(saved.doc))
    else setError(saved.error)
  }

  const onFlag = (reasons: FlagReason[], note: string): void =>
    void run(
      save(`${url}?depth=0`, "POST", { article: articleId, reasons, note: note || null }),
      (doc) => ({
        id: doc.id,
        reasons: doc.reasons,
        note: doc.note,
        createdAt: doc.createdAt,
        flaggedBy: viewer,
      }),
    )

  const onFixed = (): void => {
    if (!flag) return
    void run(save(`${url}/${flag.id}?depth=0`, "PATCH", { status: "fixed" }), () => null)
  }

  const onReady = (reply: string): void => {
    if (!flag) return
    void run(save(`${url}/${flag.id}/ready`, "POST", { reply }), (doc) => ({
      ...flag,
      reply: doc.reply,
      readyAt: doc.readyAt,
      readyBy: viewer,
    }))
  }

  return (
    <FlagNote
      canManage={canManage}
      flag={flag}
      busy={busy}
      error={error}
      onFlag={onFlag}
      onFixed={onFixed}
      onReady={onReady}
    />
  )
}
