import type { Block } from "payload"

import { blockImages } from "@/blocks/blockImages"

/** Holds nothing of its own: what it shows is whatever editors are running under Campaigns. */
export const Campaign: Block = {
  slug: "campaign",
  interfaceName: "CampaignBlock",
  labels: { singular: "Campaign", plural: "Campaigns" },
  admin: { images: blockImages("campaign"), disableBlockName: true },
  fields: [
    {
      name: "notice",
      type: "ui",
      admin: { components: { Field: "@/blocks/Campaign/Notice#CampaignNotice" } },
    },
  ],
}
