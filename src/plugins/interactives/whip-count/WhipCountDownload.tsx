"use client"

import { DownloadIcon } from "lucide-react"
import React, { useRef, useState } from "react"

import { Button } from "@/components/ui/button"

import type { WhipCountData } from "./model"

/** Draws the count with the logo beside `button` and saves it, logging when it can't. */
async function saveWhipCount(
  title: string,
  data: WhipCountData,
  button: HTMLButtonElement | null,
): Promise<void> {
  try {
    const [{ drawWhipCountSVG }, save] = await Promise.all([
      import("./picture"),
      import("@/plugins/interactives/picture/save"),
    ])
    const logo =
      button?.closest("[data-whip-count]")?.querySelector("[data-whip-count-logo] svg") ?? null
    const palette = logo ? save.themePalette(logo) : undefined
    const svg = drawWhipCountSVG({
      title,
      data,
      palette,
      logo: save.logoMarkup(logo, palette?.ink ?? "#171717"),
      fontFaces: await save.fontFaces(),
      now: new Date(),
    })
    await save.saveSVGAsPNG(svg, save.pictureFileName(title, "whip-count"))
  } catch (error) {
    console.error("Could not download the count", error)
  }
}

/**
 * Saves the public count as a PNG with the logo in its corner, for readers to share. The
 * drawing code, and the code that turns an SVG into a PNG in the page's theme, load on the
 * first click.
 */
export function DownloadWhipCountButton({
  title,
  data,
}: {
  title: string
  data: WhipCountData
}): React.ReactNode {
  const ref = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)

  async function download(): Promise<void> {
    setBusy(true)
    await saveWhipCount(title, data, ref.current)
    setBusy(false)
  }

  return (
    <Button
      ref={ref}
      type="button"
      variant="outline"
      size="sm"
      disabled={busy}
      onClick={download}
      className="shrink-0"
    >
      <DownloadIcon className="size-3.5" />
      Download PNG
    </Button>
  )
}
