import type { BlockJSX } from "payload"

import type { TimelineBlock } from "@/payload-types"

type TimelineEvent = NonNullable<TimelineBlock["events"]>[number]

/** `- 2024-03-01 **Title**: description`, the title and description each optional. */
const EVENT = /^-\s+(\d{4}-\d{2}-\d{2})(?:\s+\*\*(.+?)\*\*)?(?::?\s*(.*))?$/

const day = (date: string) => date.slice(0, 10)

const eventLine = ({ date, title, description, avatar, enableCitation }: TimelineEvent) => {
  if (avatar || enableCitation || description?.includes("\n")) {
    throw new Error(
      "A timeline event with an avatar, a citation or a description of several lines can't be written as Markdown",
    )
  }
  return [
    `- ${day(date)}`,
    title && ` **${title}**`,
    description && `${title ? ":" : ""} ${description}`,
  ]
    .filter(Boolean)
    .join("")
}

/**
 * A timeline in a help doc's Markdown, one dated event per line:
 *
 *     <timeline title="How a bill moves">
 *     - 2024-01-03 **Introduced**: Referred to committee.
 *     - 2024-02-14 **Passed the House**
 *     </timeline>
 */
export const timelineJSX: BlockJSX = {
  doNotTrimChildren: true,
  export: ({ fields }) => {
    const { title, events } = fields as unknown as TimelineBlock
    return {
      props: title ? { title } : {},
      children: (events ?? []).map(eventLine).join("\n"),
    }
  },
  import: ({ children, props }) => ({
    title: typeof props.title === "string" ? props.title : undefined,
    events: children
      .split("\n")
      .map((line) => EVENT.exec(line.trim()))
      .filter((match): match is RegExpExecArray => match !== null)
      .map(([, date, title, description]) => ({
        date: `${date}T12:00:00.000Z`,
        ...(title && { title }),
        ...(description && { description }),
      })),
  }),
}
