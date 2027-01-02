import { ArrowRightIcon } from "lucide-react"
import Image from "next/image"
import React from "react"

import { achievementIcon } from "@/components/achievementIcons"
import { PrefetchLink } from "@/components/Link/PrefetchLink"
import { LinkButton } from "@/components/ui/link-button"
import type { NextGoal } from "@/plugins/achievements"
import { cn } from "@/utilities/utils"

import { pinPicture } from "./achievementPins"
import type { CardPieces } from "./cardPieces"
import { ProgressBars } from "./ProgressBars"
import { volumeName } from "./volumeName"

/** What the button on the top goal says, and the words before the article's title on the rest. */
function wordsFor({ rule, volume, topic, progress }: NextGoal): { button: string; lead: string } {
  switch (rule) {
    case "firstListen":
      return { button: "Listen to it", lead: "Listen to" }
    case "firstComment":
      return { button: "Join in", lead: "Join in on" }
    case "firstVolume": {
      const left = progress ? progress.total - progress.done : 0
      return {
        button: !progress?.done
          ? "Start it"
          : left === 1
            ? "Read the last one"
            : "Read the next one",
        lead: volume ? `${progress?.done ? "Next in" : "Start"} ${volumeName(volume)}` : "Read",
      }
    }
    case "fiveTopics":
      return { button: "Read it", lead: topic ? `Try ${topic}` : "Read" }
    default:
      return { button: "Read it", lead: "Read" }
  }
}

const hrefOf = ({ rule, article }: NextGoal) =>
  rule === "firstComment" ? `${article.href}#comments` : article.href

function progressLabel({ volume, progress }: NextGoal): string {
  const { done, total } = progress!
  return volume
    ? `${done} of ${total} articles read in ${volumeName(volume)}`
    : `${done} of ${total} topics`
}

const Progress: React.FC<{ goal: NextGoal }> = ({ goal }) =>
  goal.progress?.done ? (
    <div className="space-y-1.5">
      <ProgressBars {...goal.progress} />
      <p className="text-muted-foreground text-sm">{progressLabel(goal)}</p>
    </div>
  ) : null

const Pin: React.FC<{ goal: NextGoal; pieces?: CardPieces; className: string }> = ({
  goal,
  pieces,
  className,
}) => (
  <Image
    src={pinPicture(goal.starter, pieces)}
    width={132}
    height={132}
    alt=""
    unoptimized
    className={cn("mb-0! shrink-0", className)}
  />
)

/** The icon comments show for it, for a site with cards switched off. */
const GoalIcon: React.FC<{ goal: NextGoal; className: string }> = ({ goal, className }) => {
  const { icon: Icon, className: color } = achievementIcon(goal.starter)
  return (
    <span
      className={cn(
        "bg-muted flex shrink-0 items-center justify-center rounded-full",
        color,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-1/2" />
    </span>
  )
}

const Gives: React.FC<{ goal: NextGoal; className: string }> = ({ goal: { gives }, className }) =>
  gives ? (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <span className={cn("relative shrink-0", gives.ink && "dark:brightness-300", className)}>
        <Image src={gives.image} alt="" fill unoptimized className="mb-0! object-contain" />
      </span>
      Earns the {gives.name}
    </p>
  ) : null

/** The achievements a reader can earn next: the closest one large, the others under it. */
export const NextUp: React.FC<{
  goals: NextGoal[]
  /** The published pieces, for the pins. */
  pieces?: CardPieces
  /** Under the Achievements heading of a site without cards, so with icons instead of pins. */
  nested?: boolean
}> = ({ goals, pieces, nested = false }) => {
  const [top, ...others] = goals
  if (!top) return null
  const Heading = nested ? "h3" : "h2"
  const Label = nested ? "h4" : "h3"
  const look = (goal: NextGoal, className: string) =>
    nested ? (
      <GoalIcon goal={goal} className={className} />
    ) : (
      <Pin goal={goal} pieces={pieces} className={className} />
    )
  return (
    <section className="space-y-6">
      <Heading className={nested ? "text-xl" : "md:text-3xl"}>Next up</Heading>
      <div className="space-y-4">
        <div className="flex items-start gap-4">
          {look(top, "size-14")}
          <div className="space-y-1">
            <Label className="mt-0! text-lg leading-tight">{top.label}</Label>
            <p className="text-muted-foreground text-sm">{top.how}</p>
          </div>
        </div>
        <Progress goal={top} />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0 space-y-3">
            <p className="font-serif text-lg font-bold">{top.article.title}</p>
            <LinkButton variant="branded" href={hrefOf(top)}>
              {wordsFor(top).button} <ArrowRightIcon />
            </LinkButton>
          </div>
          <Gives goal={top} className="size-12" />
        </div>
      </div>
      {others.length ? (
        <ul className="space-y-5">
          {others.map((goal) => (
            <li key={goal.key} className="flex items-start gap-4 border-t pt-5">
              {look(goal, "size-11")}
              <div className="min-w-0 grow space-y-1.5">
                <p className="font-semibold">{goal.label}</p>
                <p className="text-muted-foreground text-sm">{goal.how}</p>
                <Progress goal={goal} />
                <p className="text-sm">
                  {wordsFor(goal).lead}:{" "}
                  <PrefetchLink
                    href={hrefOf(goal)}
                    className="font-serif text-base font-bold underline underline-offset-4"
                  >
                    {goal.article.title}
                  </PrefetchLink>
                </p>
                <Gives goal={goal} className="size-8" />
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
