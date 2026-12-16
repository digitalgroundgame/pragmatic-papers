import { formatTimelineDate } from "@/blocks/Timeline/converters"
import { CMSLink } from "@/components/Link"
import { linkHref } from "@/utilities/linkField"
import { cn } from "@/utilities/utils"

import { Media } from "@/components/Media"
import { TimelineEventReveal } from "./TimelineEventReveal"
import type { TimelineAvatar, TimelineBaseProps, TimelineEvent } from "./types"

const Citation: React.FC<Pick<TimelineEvent, "date" | "enableCitation" | "citation">> = ({
  date,
  enableCitation,
  citation,
}) => {
  if (!enableCitation || !citation || !linkHref(citation)) return null
  // The accessible name starts with the visible label ("[1]"), so speech users
  // can say what they see (WCAG 2.5.3, axe's label-content-name-mismatch).
  const label = citation.label?.trim()
  const when = formatTimelineDate(date)
  return (
    <CMSLink
      link={citation}
      className={cn(
        "text-brand-text hover:text-foreground ml-1 text-sm underline underline-offset-2 transition-colors",
      )}
      aria-label={label ? `${label}, citation for ${when}` : `Citation for ${when}`}
    />
  )
}

const Avatar: React.FC<{ media: TimelineAvatar }> = ({ media }) => (
  <Media
    media={media}
    variant="thumbnail"
    sizes="64px"
    className="size-16 shrink-0 rounded-full border object-cover"
  />
)

/**
 * One event's avatar and text. On `md+` an event on the left mirrors one on the right, so
 * the avatar and the text's edge both sit against the rail.
 */
const EventContent: React.FC<{
  event: TimelineEvent
  isLeft: boolean
}> = ({ event, isLeft }) => (
  <div
    className={cn(
      "col-start-2 row-start-1 flex items-start gap-3",
      isLeft ? "md:col-start-1 md:flex-row-reverse md:text-right" : "md:col-start-3",
    )}
  >
    {typeof event.avatar === "object" && event.avatar && <Avatar media={event.avatar} />}
    <div className="min-w-0 flex-1">
      <div className="text-brand-text font-serif text-sm font-bold tracking-wide">
        {formatTimelineDate(event.date)}
      </div>
      {event.title && <div>{event.title}</div>}
      <p className="text-muted-foreground text-sm text-pretty">
        {event.description}
        <Citation
          date={event.date}
          enableCitation={event.enableCitation}
          citation={event.citation}
        />
      </p>
    </div>
  </div>
)

/**
 * Events on a grid: rail | event below `md`, event | rail | event from `md`, alternating
 * sides. Each event is a subgrid row, so its dot sits in the rail column. The rail is the
 * list's `::before`, placed in the rail column and stretched over the whole list.
 */
export const Timeline: React.FC<TimelineBaseProps> = ({ events, title, className }) => {
  return (
    <div className={cn("prose-p:my-0 prose-img:my-0 w-full", className)}>
      {title && <h3 className="mb-4">{title}</h3>}
      <ol
        className={cn(
          "relative my-0! grid list-none grid-cols-[auto_1fr] gap-x-4 gap-y-12 border-y py-6 ps-0!",
          "md:grid-cols-[1fr_auto_1fr] md:gap-x-8 md:gap-y-6",
          "before:bg-border before:absolute before:inset-0 before:col-[1/2] before:mx-auto before:w-px before:content-['']",
          "md:before:col-[2/3]",
        )}
      >
        {events.map((event, index) => {
          const isLeft = index % 2 === 0
          return (
            <TimelineEventReveal
              key={index}
              className="col-span-full my-0! grid grid-cols-subgrid ps-0!"
            >
              <span
                aria-hidden
                className={cn(
                  "col-start-1 row-start-1 mt-1 size-3 rounded-full md:col-start-2",
                  isLeft ? "bg-brand" : "bg-foreground",
                )}
              />
              <EventContent event={event} isLeft={isLeft} />
            </TimelineEventReveal>
          )
        })}
      </ol>
    </div>
  )
}
