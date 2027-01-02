"use client"

import dynamic from "next/dynamic"

export const CampaignSlot = dynamic(() => import("./Component.client").then((m) => m.CampaignSlot))
