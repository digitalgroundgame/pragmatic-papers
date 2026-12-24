import Link from "next/link"

import { LinkPending } from "./LinkPending"

/**
 * Whether links navigate client-side. Set by the Cloudflare Worker build
 * (`withCloudflare`); the Coolify build keeps plain `<a>` links, because Cloudflare's
 * cache in front of it can't tell a page's HTML from the RSC payload next/link fetches
 * for the same URL.
 */
export const CLIENT_NAVIGATION = process.env.NEXT_PUBLIC_CLIENT_NAVIGATION === "true"

/**
 * Paths the Worker hands to the Coolify origin (`withOrigin` in src/cloudflare/origin.ts):
 * the admin panel and Payload's API aren't routes of the Worker's app, so next/link
 * can't render them.
 */
const ORIGIN_PATHS = /^\/(admin|api)(\/|$|\?|#)/

/** A same-site path next/link can navigate to, rather than a URL, hash or origin route. */
export function isClientRoute(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//") && !ORIGIN_PATHS.test(href)
}

/**
 * A link that navigates client-side with next/link where it can, prefetching the
 * destination once it scrolls into view (next/link's default), and is a plain `<a>`
 * otherwise: in the Coolify build, for URLs off the site, for routes the Worker sends to the
 * origin, and for links that open a new tab. A prefetch only downloads the page: nothing on
 * it runs, so the view count (`ReadingBeacon`) and Google Analytics don't see it. A tap that has
 * to wait for its page dims the link until it arrives (`LinkPending`).
 */
export const PrefetchLink: React.FC<React.ComponentProps<"a">> = ({ href, children, ...props }) => {
  if (!CLIENT_NAVIGATION || !href || !isClientRoute(href) || props.target === "_blank") {
    return (
      <a href={href} {...props}>
        {children}
      </a>
    )
  }

  return (
    <Link href={href} {...props}>
      {children}
      <LinkPending />
    </Link>
  )
}
