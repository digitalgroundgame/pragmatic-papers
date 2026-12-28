import React, { useId } from "react"

/** A setting: what it is on the left, its control on the right; stacked on phones. */
export const SettingsRow: React.FC<{
  title: string
  description: React.ReactNode
  id?: string
  children?: React.ReactNode
}> = ({ title, description, id, children }) => {
  const headingId = useId()
  return (
    <section
      id={id}
      // A row with an ID can be sent the focus.
      tabIndex={id ? -1 : undefined}
      aria-labelledby={headingId}
      className="grid scroll-mt-24 gap-x-12 gap-y-4 border-t py-8 outline-none first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <div className="space-y-1">
        <h2
          id={headingId}
          className="font-sans text-base font-semibold tracking-normal md:text-base"
        >
          {title}
        </h2>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  )
}
