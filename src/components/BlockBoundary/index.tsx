"use client"

import { catchError, type ErrorInfo } from "next/error"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import { captureException } from "@/sentryClient"

interface BlockBoundaryProps {
  /** What failed, as the start of a sentence: "This map". */
  what: string
}

/**
 * Renders the block again. When its chunk didn't arrive (a dropped connection, or a deploy that
 * replaced it), React.lazy keeps that failure for as long as the page is open, so reload instead.
 */
function tryAgain(error: unknown, reset: () => void): void {
  if (error instanceof Error && error.name === "ChunkLoadError") location.reload()
  else reset()
}

function BlockFailed({ what }: BlockBoundaryProps, { error, reset }: ErrorInfo): React.ReactNode {
  useEffect(() => {
    captureException(error, {
      mechanism: { handled: true, type: "auto.function.nextjs.block_error" },
    })
  }, [error])

  return (
    <div
      role="alert"
      className="not-prose text-muted-foreground my-8 rounded-sm border border-dashed p-6 text-center font-sans text-sm"
    >
      {what} couldn&apos;t load.{" "}
      <Button variant="link" className="h-auto p-0" onClick={() => tryAgain(error, reset)}>
        Try again
      </Button>
    </div>
  )
}

/**
 * Keeps a crash in the browser inside the part of the page that crashed. It catches nothing on
 * the server: a render error there still takes the page to the route's error.tsx.
 */
export const BlockBoundary = catchError(BlockFailed)
