"use client"

import { Button } from "@payloadcms/ui/elements/Button"
import { usePreferences } from "@payloadcms/ui/providers/Preferences"
import { useRouter } from "next/navigation"
import { PREFERENCE_KEYS } from "payload/shared"
import { useState } from "react"

import { DASHBOARD_VIEW_KEY, type DashboardView } from "../view"

import "./ViewSwitchButton.css"

const LABELS: Record<DashboardView, string> = {
  role: "Switch to classic view",
  classic: "Back to my dashboard",
}

export interface ViewSwitchControlProps {
  view: DashboardView
  saving: boolean
  onSwitch: () => void
}

/** The button itself, apart from the preferences it saves. */
export function ViewSwitchControl({
  view,
  saving,
  onSwitch,
}: ViewSwitchControlProps): React.JSX.Element {
  return (
    <div className="dashboard-view-switch">
      <Button
        buttonStyle="secondary"
        size="small"
        margin={false}
        disabled={saving}
        onClick={onSwitch}
      >
        {LABELS[view]}
      </Button>
    </div>
  )
}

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
