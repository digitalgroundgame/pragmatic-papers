import { repoDocByline } from "@/plugins/docs/byline"

interface DocBylineProps {
  syncedFromRepo?: boolean | null
  /** A synced doc's writer when it isn't Claude. */
  writtenBy?: string | null
  /** The doc's author, populated when readers may read the user (staff); otherwise an id. */
  author?: number | string | { name?: string | null } | null
}

/**
 * A doc's byline, as an article's names its writers: for a doc synced from the repo, Claude or
 * whoever its file names (readers can't look up the account), otherwise the editor who wrote it
 * or took it over, and nothing when the author can't be read.
 */
export function DocByline({ syncedFromRepo, writtenBy, author }: DocBylineProps): React.ReactNode {
  const name = typeof author === "object" ? author?.name : null
  const byline = syncedFromRepo ? repoDocByline(writtenBy) : name ? `By ${name}` : null
  if (!byline) return null
  return <p className="text-muted-foreground font-sans text-sm">{byline}</p>
}
