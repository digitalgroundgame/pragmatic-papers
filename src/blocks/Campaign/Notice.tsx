import React from "react"

export const CampaignNotice: React.FC = () => (
  <div className="field-description">
    <span>
      Shows each reader the first running campaign in{" "}
      <a href="/admin/collections/campaigns">Campaigns</a> that&apos;s for them, until they do what
      it asks. It shows nothing when there isn&apos;t one, or while Campaigns is off in Settings.
      You count as signed in, so you won&apos;t see one for readers who aren&apos;t.
    </span>
  </div>
)
