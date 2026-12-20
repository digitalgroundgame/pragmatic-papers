import { Button } from "@payloadcms/ui/elements/Button"

import type { DashboardView } from "../view"

import "./ViewSwitchControl.css"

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
