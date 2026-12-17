"use client"

import NextImage, { type ImageProps } from "next/image"
import type React from "react"
import { useState, useSyncExternalStore } from "react"

import { loadedCopy } from "./loadedCopy"

const unsubscribe = (): void => undefined
const subscribe = (): (() => void) => unsubscribe

/**
 * next/image, shown first over a copy of the same picture this page has already loaded at
 * another width (a card's, on the way into its article), in place of the blur.
 */
export function CachedCopyImage({
  src,
  style,
  placeholder,
  onLoad,
  ...props
}: ImageProps & { src: string }): React.ReactNode {
  const copy = useSyncExternalStore(
    subscribe,
    () => loadedCopy(src),
    () => null,
  )
  const [loaded, setLoaded] = useState(false)
  const showCopy = copy && !loaded

  return (
    <NextImage
      {...props}
      src={src}
      placeholder={showCopy || loaded ? "empty" : placeholder}
      style={
        showCopy
          ? {
              ...style,
              backgroundImage: `url("${copy}")`,
              backgroundSize: "cover",
              backgroundPosition: style?.objectPosition ?? "50% 50%",
              backgroundRepeat: "no-repeat",
            }
          : style
      }
      onLoad={(event) => {
        setLoaded(true)
        onLoad?.(event)
      }}
    />
  )
}
