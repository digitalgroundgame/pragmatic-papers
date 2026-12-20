import type { LinkField } from "@/payload-types"

import { type TimelineEvent } from "@/components/Timeline/types"
import type { SerializedLexicalNode } from "../richtext"

const buildCitation = (citation?: LinkField) =>
  citation
    ? { type: "custom" as const, url: citation.url, label: citation.label, newTab: true }
    : undefined

export const createTimelineBlock = (
  events: TimelineEvent[],
  title?: string,
): SerializedLexicalNode => {
  const node = {
    type: "block",
    fields: {
      blockType: "timeline",
      title: title ?? null,
      events: events.map((e) => ({
        date: e.date,
        title: e.title ?? null,
        description: e.description,
        avatar: e.avatar ?? null,
        enableCitation: Boolean(e.citation),
        ...(e.citation && { citation: buildCitation(e.citation) }),
      })),
    },
    format: "",
    version: 2,
  }
  return node
}
