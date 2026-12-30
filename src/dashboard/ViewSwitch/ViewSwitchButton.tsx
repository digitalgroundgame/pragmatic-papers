"use client"

// The barrel, not a deep path: the provider's context lives in the bundle Payload's admin uses.
import { usePreferences } from "@payloadcms/ui"
import { useRouter } from "next/navigation"
import { PREFERENCE_KEYS } from "payload/shared"
import { useState } from "react"

import { DASHBOARD_VIEW_KEY, type DashboardView } from "../view"

import { ViewSwitchControl } from "./ViewSwitchControl"

/** Saves the other view and clears any rearranged layout, so the new default shows. */
export function ViewSwitchButton({ view }: { view: DashboardView }): React.JSX.Element {
  const { setPreference } = usePreferences()
  const router = useRouter()
  const [saving, setSaving] = useState(false)

  const switchView = () => {
    setSaving(true)
    void setPreference(DASHBOARD_VIEW_KEY, view === "role" ? "classic" : "role")
      .then(() => setPreference(PREFERENCE_KEYS.DASHBOARD_LAYOUT, null))
      .then(() => router.refresh())
      .catch((error: unknown) => console.error("Couldn't switch the dashboard view", error))
      .finally(() => setSaving(false))
  }

  return <ViewSwitchControl view={view} saving={saving} onSwitch={switchView} />
}
