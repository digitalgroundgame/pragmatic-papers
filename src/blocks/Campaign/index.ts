import { defineBlock } from "@/blocks/types"

export const campaignBlock = defineBlock({
  slug: "campaign",
  picker: () => import("./picker"),
})
