"use client"

import { Snowflake } from "lucide-react"
import React from "react"

import { Button } from "@/components/ui/button"

import { setSnowStopped, useSnow } from "./snow"

interface SnowToggleProps {
  /** The reader's date, for stories and tests. */
  today?: Date
}

/** Stops and restarts the holiday snow. Renders nothing out of season. */
export function SnowToggle({ today }: SnowToggleProps): React.ReactNode {
  const snow = useSnow(today)
  if (snow === "off-season") return null

  const falling = snow === "falling"
  const label = falling ? "Stop the snow" : "Let it snow"
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="motion-reduce:hidden"
      aria-label={label}
      title={label}
      onClick={() => setSnowStopped(falling)}
    >
      <Snowflake className={falling ? "size-5" : "size-5 opacity-50"} />
    </Button>
  )
}
