/**
 * How a doc synced from the repo is credited, on its page and in the bell: to Claude, or to whoever
 * its front matter's `writtenBy` names. Kept apart from `docsAccount.ts`, which is server-only.
 */
export const repoDocByline = (writtenBy?: string | null): string => `By ${writtenBy || "Claude"}`
