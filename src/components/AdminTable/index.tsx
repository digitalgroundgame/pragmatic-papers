// Payload's table stylesheet comes with its Table element. The admin loads it with the rest of
// Payload's CSS; this import brings it where that isn't loaded (Storybook).
import "@payloadcms/ui/elements/Table"
import { cn } from "@/utilities/utils"

import "./AdminTable.css"

export interface AdminTableProps extends React.ComponentProps<"table"> {
  /** Shown above the table, as its accessible name. */
  caption?: React.ReactNode
  /** Payload's bordered, tighter table, for figures rather than lists. */
  condensed?: boolean
}

/**
 * A table styled as Payload's own list views are (its `table` classes), for admin components.
 * Write the rows as plain `thead`/`tbody` markup, so row headers and captions keep their
 * meaning; Payload's Table element can't hold either.
 */
export function AdminTable({
  caption,
  condensed,
  className,
  children,
  ...props
}: AdminTableProps): React.ReactNode {
  return (
    <div
      className={cn("table", "admin-table", condensed && "table--appearance-condensed", className)}
    >
      <table cellPadding={0} cellSpacing={0} {...props}>
        {caption && <caption>{caption}</caption>}
        {children}
      </table>
    </div>
  )
}

/** Secondary text in an admin component, in Payload's muted grey. */
export function AdminMuted({ className, ...props }: React.ComponentProps<"span">): React.ReactNode {
  return <span className={cn("admin-muted", className)} {...props} />
}
