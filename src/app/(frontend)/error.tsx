"use client"

import { CircleAlert } from "lucide-react"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { LinkButton } from "@/components/ui/link-button"
import { captureException } from "@/sentryClient"

/**
 * What a page that fails to render shows, inside the layout, so the header and footer stay.
 * An error in the layout itself still reaches global-error.tsx, which replaces it.
 */
export default function PageError({
  error,
  retry,
}: {
  error: unknown
  retry: () => void
}): React.ReactElement {
  useEffect(() => {
    // An error caught here never reaches Sentry's own handlers. Unhandled: the page is gone.
    captureException(error, {
      mechanism: { handled: false, type: "auto.function.nextjs.page_error" },
    })
  }, [error])

  return (
    <Empty role="alert" className="py-28">
      <EmptyHeader>
        <EmptyMedia>
          <CircleAlert className="text-muted-foreground size-5" />
        </EmptyMedia>
        <EmptyTitle>
          <h1 className="text-xl">This page didn&apos;t load</h1>
        </EmptyTitle>
        <EmptyDescription>
          Something went wrong on our side. Trying again often fixes it.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <LinkButton variant="outline" href="/">
          Go home
        </LinkButton>
      </EmptyContent>
    </Empty>
  )
}
