"use client"

import { useConfig } from "@payloadcms/ui"
import { useState } from "react"

import type { ArticleFlag } from "@/payload-types"

import type { FlagPerson } from "../people"
import { ARTICLE_FLAGS_SLUG, type FlagReason } from "../reasons"
import type { FlagView } from "../view"
import { FlagList } from "./FlagList"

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

/** The article's flags, wired to the flags collection's API. */
export function ArticleFlagPanel({
  articleId,
  canManage,
  viewer,
  initialFlags,
}: {
  articleId: number | string
  canManage: boolean
  /** Whoever is looking, for what they just said. */
  viewer: FlagPerson | null
  initialFlags: FlagView[]
}): React.ReactNode {
  const {
    config: {
      routes: { api },
    },
  } = useConfig()
  const [flags, setFlags] = useState(initialFlags)
  const url = `${api}/${ARTICLE_FLAGS_SLUG}`

  const change = (id: number, next: (flag: FlagView) => FlagView): void =>
    setFlags((current) => current.map((flag) => (flag.id === id ? next(flag) : flag)))

  const onFlag = async (reasons: FlagReason[], note: string): Promise<string | null> => {
    const { doc, error } = await save(`${url}?depth=0`, "POST", {
      article: articleId,
      reasons,
      note: note || null,
    })
    if (!doc) return error
    setFlags((current) => [
      {
        id: doc.id,
        status: doc.status,
        waitingOn: doc.waitingOn,
        reasons: doc.reasons,
        note: doc.note,
        createdAt: doc.createdAt,
        flaggedBy: viewer,
        messages: [],
      },
      ...current,
    ])
    return null
  }

  const onMessage = async (id: number, body: string): Promise<string | null> => {
    const { doc, error } = await save(`${url}/${id}/messages`, "POST", { body })
    if (!doc) return error
    const said = doc.messages?.at(-1)
    change(id, (flag) => ({
      ...flag,
      waitingOn: doc.waitingOn,
      messages: said ? [...flag.messages, { ...said, by: viewer }] : flag.messages,
    }))
    return null
  }

  const onFixed = async (id: number): Promise<string | null> => {
    const { doc, error } = await save(`${url}/${id}?depth=0`, "PATCH", { status: "fixed" })
    if (!doc) return error
    change(id, (flag) => ({ ...flag, status: "fixed", fixedAt: doc.fixedAt }))
    return null
  }

  return (
    <FlagList
      canManage={canManage}
      flags={flags}
      onFlag={onFlag}
      onMessage={onMessage}
      onFixed={onFixed}
    />
  )
}
