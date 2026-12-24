"use client"

import { catchError, type ErrorInfo } from "next/error"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import { captureException } from "@/sentryClient"

interface BlockBoundaryProps {
  /** What failed, as the start of a sentence: "This map". */
  what: string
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
      <Button variant="link" className="h-auto p-0" onClick={() => reset()}>
        Try again
      </Button>
    </div>
  )
}

/**
 * Keeps a crash in the browser inside the part of the page that crashed. For client components:
 * a server component that throws under this within `<Suspense>` answers 200, and the edge would
 * keep the broken page, so those are left to the route's error.tsx.
 */
export const BlockBoundary = catchError(BlockFailed)
