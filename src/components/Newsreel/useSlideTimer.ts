"use client"

import { useEffect, useEffectEvent, useRef } from "react"

/**
 * Fills `barRef`'s element from left to right over `durationMs`, once per `slideKey`, and calls
 * `onDone` when it's full. `playing` pauses and resumes the fill where it stands. Runs on the
 * Web Animations API, so the browser animates the bar and nothing re-renders while it fills.
 * Off (`enabled` false, as for readers who ask for reduced motion) or where `animate` is
 * missing (jsdom), nothing animates and nothing finishes.
 */
export function useSlideTimer({
  barRef,
  slideKey,
  durationMs,
  playing,
  enabled = true,
  onDone,
}: {
  barRef: React.RefObject<HTMLElement | null>
  slideKey: string | number
  durationMs: number
  playing: boolean
  enabled?: boolean
  onDone: () => void
}): void {
  const animationRef = useRef<Animation | null>(null)
  const done = useEffectEvent(onDone)
  const isPlaying = useEffectEvent(() => playing)

  useEffect(() => {
    const bar = barRef.current
    if (!enabled || !bar || typeof bar.animate !== "function") return
    const animation = bar.animate([{ scale: "0 1" }, { scale: "1 1" }], {
      duration: durationMs,
      easing: "linear",
      fill: "forwards",
    })
    if (!isPlaying()) animation.pause()
    animation.onfinish = () => done()
    animationRef.current = animation
    return () => {
      animation.onfinish = null
      animation.cancel()
      animationRef.current = null
    }
  }, [barRef, slideKey, durationMs, enabled])

  useEffect(() => {
    const animation = animationRef.current
    if (!animation) return
    if (playing) animation.play()
    else animation.pause()
  }, [playing])
}
