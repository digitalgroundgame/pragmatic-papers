"use client"
import dynamic from "next/dynamic"

// The card and its motion load only for a reader whose campaign shows theirs.
export const CardPreview = dynamic(() =>
  import("@/components/CampaignPopup/CardPreview").then((m) => m.CardPreview),
)
