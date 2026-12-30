import { Button } from "@payloadcms/ui/elements/Button"
import { Pill, type PillStyle } from "@payloadcms/ui/elements/Pill"

import { AdminMuted, AdminTable } from "@/components/AdminTable"
import {
  excerpt,
  mergePosts,
  postKey,
  postText,
  withoutHidden,
  type TickerPost,
} from "@/components/Ticker/items"

import "./TickerPostsTable.css"

const SOURCE_LABELS: Record<TickerPost["source"], string> = {
  bluesky: "Bluesky",
  x: "X",
  substack: "Substack",
}

export type TickerPostStatus = "shown" | "hidden" | "waiting"

const STATUS_LABELS: Record<TickerPostStatus, string> = {
  shown: "Visible",
  hidden: "Hidden",
  waiting: "Queued",
}

const STATUS_PILLS: Record<TickerPostStatus, PillStyle> = {
  shown: "success",
  hidden: "warning",
  waiting: "light-gray",
}

/**
 * Every post the sources returned, newest first, and whether the ticker shows it with these
 * links hidden: the newest are shown, and a post older than those, or with the same words as a
 * newer one, waits.
 */
export function tickerPostStatuses(
  lists: TickerPost[][],
  hidden: readonly string[],
): { post: TickerPost; status: TickerPostStatus }[] {
  const hiddenKeys = new Set(hidden.map(postKey).filter(Boolean))
  const shown = new Set(
    mergePosts(lists.map((list) => withoutHidden(list, hidden))).map((post) => post.id),
  )
  return lists
    .flat()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((post) => ({
      post,
      status: hiddenKeys.has(postKey(post.url))
        ? "hidden"
        : shown.has(post.id)
          ? "shown"
          : "waiting",
    }))
}

const posted = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
})

/**
 * The Header's ticker tab: what the sources hold right now, each post with a button that
 * hides it from the ticker or shows it again.
 */
export function TickerPostsTable({
  lists,
  hidden,
  onToggle,
  disabled = false,
}: {
  lists: TickerPost[][]
  /** The links in the global's Hidden posts, saved or not. */
  hidden: readonly string[]
  onToggle: (post: TickerPost, hide: boolean) => void
  disabled?: boolean
}): React.ReactNode {
  const rows = tickerPostStatuses(lists, hidden)
  return (
    <AdminTable
      caption={
        <>
          Posts right now
          <div className="ticker-posts__intro">
            <AdminMuted>
              What the accounts under Integrations posted lately. Hide one and save, and it&apos;s
              gone from the ticker.
            </AdminMuted>
          </div>
        </>
      }
    >
      <thead>
        <tr>
          <th scope="col">Post</th>
          <th scope="col">Status</th>
          <th scope="col">
            <span className="ticker-posts__sr-only">Action</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={3}>
              <AdminMuted>
                No posts right now. Integrations shows whether each account is connected here.
              </AdminMuted>
            </td>
          </tr>
        )}
        {rows.map(({ post, status }) => {
          const hide = status !== "hidden"
          const text = excerpt(postText(post)) || post.url
          return (
            <tr key={post.id}>
              <td>
                <a href={post.url} target="_blank" rel="noopener noreferrer">
                  {text}
                </a>
                <div>
                  <AdminMuted>
                    {SOURCE_LABELS[post.source]} ·{" "}
                    <time dateTime={post.createdAt} suppressHydrationWarning>
                      {posted.format(new Date(post.createdAt))}
                    </time>
                  </AdminMuted>
                </div>
              </td>
              <td>
                <Pill pillStyle={STATUS_PILLS[status]} size="small">
                  {STATUS_LABELS[status]}
                </Pill>
              </td>
              <td className="ticker-posts__action">
                <Button
                  buttonStyle="secondary"
                  size="small"
                  margin={false}
                  disabled={disabled}
                  aria-label={`${hide ? "Hide" : "Show"}: ${text}`}
                  onClick={() => onToggle(post, hide)}
                >
                  {hide ? "Hide" : "Show"}
                </Button>
              </td>
            </tr>
          )
        })}
      </tbody>
    </AdminTable>
  )
}
