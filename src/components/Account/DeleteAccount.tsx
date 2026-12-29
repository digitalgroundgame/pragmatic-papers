"use client"

import { useRouter } from "next/navigation"
import React, { useState } from "react"

import { Button } from "@/components/ui/button"

import { SettingsRow } from "./SettingsRow"

export const DeleteAccount: React.FC<{ url: string }> = ({ url }) => {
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
    <SettingsRow
      title="Delete your account"
      description="Your account, your sign-ins and the words of your comments are deleted for good. Replies other people wrote to you stay, under a note that the comment was removed."
    >
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {confirming ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
            {deleting ? "Deleting…" : "Yes, delete my account"}
          </Button>
          <Button variant="ghost" disabled={deleting} onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        <Button variant="destructive" onClick={() => setConfirming(true)}>
          Delete account
        </Button>
      )}
    </SettingsRow>
  )
}
