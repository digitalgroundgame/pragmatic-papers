"use client"

import type { RecommendedArticleCandidate } from "@/app/(frontend)/recommended-articles.json/route"
import { HoverPrefetchLink } from "@/components/Link/HoverPrefetchLink"
import { Media } from "@/components/Media"
import { Button } from "@/components/ui/button"
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel"
import { formatTimeAgo } from "@/utilities/formatDate"
import { cn } from "@/utilities/utils"
import { sendGAEvent } from "@next/third-parties/google"
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react"
import React, { useEffect, useRef, useState } from "react"
import type { NewsreelOrientation } from "./frame"
import { useSlideTimer } from "./useSlideTimer"

export const SLIDE_MS = 6000

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"

/** Starts true, so nothing moves before the reader's setting is read. */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true)
  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION_QUERY)
    const sync = () => setReduced(query.matches)
    sync()
    query.addEventListener("change", sync)
    return () => query.removeEventListener("change", sync)
  }, [])
  return reduced
}

/** Whether the element is at least half on screen now (unlike `useInView`, it goes back). */
function useOnScreen(ref: React.RefObject<Element | null>): boolean {
  const [onScreen, setOnScreen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new IntersectionObserver(
      ([entry]) => setOnScreen(Boolean(entry?.isIntersecting)),
      { threshold: 0.5 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return onScreen
}

function ReelButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: React.ReactNode
}): React.ReactNode {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      onClick={onClick}
      className="rounded-full bg-black/40 text-white backdrop-blur-sm hover:bg-black/60 hover:text-white focus-visible:ring-white/70 dark:hover:bg-black/60"
    >
      {children}
    </Button>
  )
}

function Slide({
  slide,
  orientation,
  position,
  total,
  active,
  load,
  onClick,
}: {
  slide: RecommendedArticleCandidate
  orientation: NewsreelOrientation
  position: number
  total: number
  active: boolean
  load: boolean
  onClick: () => void
}): React.ReactNode {
  return (
    <CarouselItem
      aria-label={`${position + 1} of ${total}`}
      aria-hidden={active ? undefined : true}
      inert={!active}
      className="relative h-full pl-0"
    >
      <HoverPrefetchLink
        href={`/articles/${slide.slug}`}
        className="group/newsreel absolute inset-0 block text-white"
        onClick={onClick}
      >
        {slide.metaImage && load ? (
          <Media
            media={slide.metaImage}
            fill
            sizes={
              orientation === "vertical"
                ? "(min-width: 1280px) 256px, (min-width: 1024px) 224px, 100vw"
                : "(min-width: 1024px) 720px, 100vw"
            }
            className="!rounded-none object-cover transition-transform duration-700 ease-out group-hover/newsreel:scale-[1.02]"
          />
        ) : (
          <span
            aria-hidden
            className="from-brand-fill/50 absolute inset-0 bg-gradient-to-br to-black"
          />
        )}
        <span
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20"
        />
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-2 p-5 sm:p-6">
          {slide.publishedAt && (
            <span className="font-sans text-xs tracking-wide text-white/75 uppercase">
              {formatTimeAgo(slide.publishedAt)}
            </span>
          )}
          <span
            className={cn(
              "font-display leading-tight",
              orientation === "vertical" ? "text-3xl" : "text-3xl sm:text-4xl",
            )}
          >
            {slide.title}
          </span>
          {slide.metaDescription && (
            <span className="line-clamp-2 max-w-prose font-serif text-sm text-white/85 sm:text-base">
              {slide.metaDescription}
            </span>
          )}
          <span className="mt-1 inline-flex items-center gap-1 font-sans text-sm font-medium group-hover/newsreel:underline">
            Read the article
            <ChevronRight aria-hidden className="size-4" />
          </span>
        </span>
      </HoverPrefetchLink>
    </CarouselItem>
  )
}
/** Fills its frame (`FRAME` in `./frame`, which Newsreel draws round it). */
export function Reel({
  slides,
  currentArticleSlug,
  orientation,
}: {
  slides: RecommendedArticleCandidate[]
  currentArticleSlug: string
  orientation: NewsreelOrientation
}): React.ReactNode {
  const [api, setApi] = useState<CarouselApi>()
  const [index, setIndex] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [rested, setRested] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const reducedMotion = usePrefersReducedMotion()
  const frameRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLSpanElement>(null)
  const onScreen = useOnScreen(frameRef)

  // Arrow keys on a slide's link move to the next slide, and the link left behind turns inert:
  // focus follows to the new slide's link rather than dropping to the page.
  const focusSlide = useRef(false)
  useEffect(() => {
    if (!focusSlide.current) return
    focusSlide.current = false
    frameRef.current
      ?.querySelector<HTMLElement>("[aria-roledescription=slide]:not([inert]) a")
      ?.focus()
  }, [index])

  useEffect(() => {
    if (!api) return
    const sync = () => setIndex(api.selectedScrollSnap())
    api.on("select", sync)
    return () => {
      api.off("select", sync)
    }
  }, [api])

  const autoPlays = !reducedMotion && !userPaused && !rested
  const playing = autoPlays && onScreen && !hovered && !focused

  const go = (next: number) => {
    const target = (next + slides.length) % slides.length
    setIndex(target)
    api?.scrollTo(target, reducedMotion)
  }

  useSlideTimer({
    barRef,
    slideKey: index,
    durationMs: SLIDE_MS,
    playing,
    enabled: !reducedMotion && !rested,
    onDone: () => {
      // One pass, then rest on the first: motion beside an article shouldn't go on for ever.
      if (index === slides.length - 1) setRested(true)
      go(index + 1)
    },
  })

  const togglePlay = () => {
    if (rested || userPaused) {
      setRested(false)
      setUserPaused(false)
    } else {
      setUserPaused(true)
    }
  }

  return (
    <Carousel
      ref={frameRef}
      setApi={setApi}
      opts={{ loop: true }}
      aria-label="Articles to read next"
      className="absolute inset-0"
      // Replaces the carousel's own arrow keys, so they wrap and jump like the buttons do.
      onKeyDownCapture={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return
        e.preventDefault()
        if (e.target instanceof HTMLAnchorElement) focusSlide.current = true
        go(index + (e.key === "ArrowRight" ? 1 : -1))
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      // Only keyboard focus holds it: browsers also focus a button that's clicked, which would
      // leave Play, Previous or Next holding the reel they just started.
      onFocus={(e) => {
        if (e.target.matches(":focus-visible")) setFocused(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <CarouselContent aria-live={playing ? "off" : "polite"} className="ml-0 h-full">
        {slides.map((slide, i) => (
          <Slide
            key={slide.slug}
            slide={slide}
            orientation={orientation}
            position={i}
            total={slides.length}
            active={i === index}
            // The pictures next to the active slide load ahead; the rest wait their turn.
            load={Math.abs(i - index) <= 1 || (index === slides.length - 1 && i === 0)}
            onClick={() =>
              sendGAEvent("event", "newsreel_click", {
                source_slug: currentArticleSlug,
                target_slug: slide.slug,
                position: i + 1,
              })
            }
          />
        ))}
      </CarouselContent>

      <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 p-3">
        <div className="flex flex-1 gap-1">
          {slides.map((slide, i) => (
            <Button
              key={slide.slug}
              variant="ghost"
              className="group/segment -my-2 h-auto min-w-0 flex-1 rounded-none p-0 py-2 hover:bg-transparent focus-visible:ring-0 dark:hover:bg-transparent"
              aria-label={`Show ${i + 1} of ${slides.length}: ${slide.title}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => go(i)}
            >
              <span className="block h-0.5 w-full overflow-hidden rounded-full bg-white/35 group-focus-visible/segment:ring-2 group-focus-visible/segment:ring-white">
                <span
                  ref={i === index ? barRef : undefined}
                  className={cn(
                    "block h-full origin-left bg-white",
                    i < index || (i === index && (reducedMotion || rested))
                      ? "scale-x-100"
                      : "scale-x-0",
                  )}
                />
              </span>
            </Button>
          ))}
        </div>
        <ReelButton label="Previous article" onClick={() => go(index - 1)}>
          <ChevronLeft />
        </ReelButton>
        <ReelButton label="Next article" onClick={() => go(index + 1)}>
          <ChevronRight />
        </ReelButton>
        {!reducedMotion && (
          <ReelButton label={autoPlays ? "Pause" : "Play"} onClick={togglePlay}>
            {autoPlays ? <Pause /> : <Play />}
          </ReelButton>
        )}
      </div>
    </Carousel>
  )
}
