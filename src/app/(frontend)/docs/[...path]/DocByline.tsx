import { REPO_DOC_BYLINE } from "@/plugins/docs/byline"

interface DocBylineProps {
  syncedFromRepo?: boolean | null
  /** The doc's author, when readers may see who it is (a public profile); otherwise an id. */
  author?: number | string | { name?: string | null } | null
}

/**
 * A doc's byline, as an article's names its writers: the site's docs account, with AI assistance,
 * for a doc synced from the repo (readers can't look up the account, so the flag says so),
 * otherwise the person who wrote it when their profile is public, and nothing when it isn't.
 */
export function DocByline({ syncedFromRepo, author }: DocBylineProps): React.ReactNode {
  const name = typeof author === "object" ? author?.name : null
  const byline = syncedFromRepo ? REPO_DOC_BYLINE : name ? `By ${name}` : null
  if (!byline) return null
  return <p className="text-muted-foreground font-sans text-sm">{byline}</p>
}
