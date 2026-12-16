import { ChartGanttIcon } from "lucide-react"

import { defineBlock } from "@/blocks/types"
import type { TimelineBlock } from "@/payload-types"

import { timelineToHTML } from "./converters"
import { describeTimeline } from "./narration"

const eventsOf = (value: unknown): Array<Record<string, unknown> | null | undefined> =>
  Array.isArray(value) ? value : []

export const timelineBlock = defineBlock<TimelineBlock>({
  slug: "timeline",
  picker: () => import("./picker"),
  html: timelineToHTML,
  narrate: describeTimeline,
  tableOfContents: ({ title }) => ({ label: title || "Timeline", icon: ChartGanttIcon }),
  media: {
    find: (block) => eventsOf(block.events).map((event) => event?.avatar),
    // An event loses its avatar.
    detach: (block, uses) => {
      const events = eventsOf(block.events)
      if (!events.some((event) => event && uses(event.avatar))) return block
      return {
        ...block,
        events: events.map((event) =>
          event && uses(event.avatar) ? { ...event, avatar: null } : event,
        ),
      }
    },
  },
})
