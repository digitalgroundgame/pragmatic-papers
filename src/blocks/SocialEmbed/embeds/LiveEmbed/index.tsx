"use client"

import { startLiveCard, type LivePlatform } from "@/blocks/SocialEmbed/embeds/LiveEmbed/platforms"
import { useInView } from "@/hooks/useInView"
import { cn } from "@/utilities/utils"
import { useEffect, useRef, useState } from "react"

interface LiveEmbedProps {
  id: string
  platform: LivePlatform
  /** The post's saved markup, already sanitized. */
  html: string
  /** Whether to replace the saved text with the platform's card. */
  enhance: boolean
}

/** Far enough ahead that the card is usually in place before the reader reaches it. */
const NEARBY = "1200px 0px"

/** Drops the class and data attributes by which a platform's script finds what to replace. */
function withoutHooks(html: string): string {
  return html.replace(/<blockquote[^>]*>/g, "<blockquote>")
}

/**
 * Fixed positioning takes the stage out of its column, so give it the column's width. Some
 * browsers fix it to the article's size container rather than the window, where a frame may
 * never be drawn: there it waits at the embed itself, and loads once that's on screen.
 */
function placeStage(stage: HTMLElement): void {
  stage.style.width = `${stage.parentElement?.clientWidth ?? 0}px`
  if (Math.round(stage.getBoundingClientRect().top) === 0) return
  stage.style.position = "absolute"
  stage.style.inset = "auto"
}

/**
 * The post's saved text, swapped for the platform's live card once that card has loaded.
 * The card loads out of sight in a second element, so a blocked script or a deleted post
 * leaves the text as it was, and the page moves at most once.
 */
export function LiveEmbed({ id, platform, html, enhance }: LiveEmbedProps): React.ReactNode {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: NEARBY })
  const stageRef = useRef<HTMLDivElement>(null)
  const [loadedHtml, setLoadedHtml] = useState<string | null>(null)
  // The live preview can swap the post under a mounted embed, whose old card doesn't count.
  const live = enhance && loadedHtml === html

  useEffect(() => {
    const stage = stageRef.current
    if (!enhance || !inView || !stage) return
    placeStage(stage)
    return startLiveCard(platform, {
      stage,
      html,
      onLoaded: () => {
        stage.removeAttribute("style")
        setLoadedHtml(html)
      },
    })
  }, [enhance, inView, platform, html])

  return (
    <div ref={ref} className="my-8 flex min-h-[240px] items-center justify-center">
      <div id={id} className="w-full max-w-[550px]">
        {!live && (
          <div
            className="[&>div]:my-0!"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: withoutHooks(html) }}
          />
        )}
        {enhance && (
          <div
            ref={stageRef}
            inert={!live}
            className={cn(
              "[&>div]:my-0!",
              // Kept inside the window: browsers don't draw a frame that's scrolled out of
              // view, and Bluesky's then never reports its height.
              !live && "pointer-events-none fixed top-0 left-0 opacity-0",
            )}
          />
        )}
      </div>
    </div>
  )
}
