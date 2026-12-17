interface DocBylineProps {
  writtenByClaude?: boolean | null
  /** The doc's author, when readers may see who it is (a public profile); otherwise an id. */
  author?: number | string | { name?: string | null } | null
}

/**
 * A doc's byline, as an article's names its writers: Claude for the docs it writes (readers
 * can't look up its account, so the flag says so), otherwise the person who wrote it when their
 * profile is public, and nothing when it isn't.
 */
export function DocByline({ writtenByClaude, author }: DocBylineProps): React.ReactNode {
  const name = writtenByClaude ? "Claude" : typeof author === "object" ? author?.name : null
  if (!name) return null
  return <p className="text-muted-foreground font-sans text-sm">By {name}</p>
}
