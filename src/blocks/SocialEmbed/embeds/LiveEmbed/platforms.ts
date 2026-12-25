export type LivePlatform = "bluesky" | "reddit" | "twitter"

interface LiveCardArgs {
  /** Empty element the platform's script may fill. */
  stage: HTMLElement
  /** The post's saved markup, as the platform's script expects it. */
  html: string
  /** Called once the card in `stage` shows the post at its full height. */
  onLoaded: () => void
  signal: AbortSignal
}

declare global {
  interface Window {
    bluesky?: { scan?: (node?: ParentNode) => void }
    twttr?: {
      events?: {
        bind?: (event: "rendered", listener: (event: { target?: Node }) => void) => void
        unbind?: (event: "rendered", listener: (event: { target?: Node }) => void) => void
      }
      widgets?: { load?: (node?: HTMLElement) => void }
    }
  }
}

const BLUESKY_ORIGIN = "https://embed.bsky.app"
const REDDIT_ORIGIN = "https://embed.reddit.com"

const scripts = new Map<string, Promise<void>>()

function runScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = src
    script.async = true
    script.onload = () => {
      script.remove()
      resolve()
    }
    script.onerror = () => {
      script.remove()
      reject(new Error(`Could not load ${src}`))
    }
    document.head.append(script)
  })
}

function runScriptOnce(src: string): Promise<void> {
  const running = scripts.get(src)
  if (running) return running
  const script = runScript(src)
  scripts.set(src, script)
  script.catch(() => scripts.delete(src))
  return script
}

async function startBluesky({ stage, html, onLoaded, signal }: LiveCardArgs): Promise<void> {
  const uri = /data-bluesky-uri="([^"]+)"/.exec(html)?.[1]
  if (!uri) return

  // Bluesky's card for a deleted post reports a height too, so ask first.
  const lookup = new URL(`${BLUESKY_ORIGIN}/oembed`)
  lookup.searchParams.set("url", uri)
  const { ok } = await fetch(lookup, { signal, credentials: "omit" })
  if (!ok) return

  await runScriptOnce(`${BLUESKY_ORIGIN}/static/embed.js`)
  if (signal.aborted) return

  window.addEventListener(
    "message",
    ({ origin, source, data }: MessageEvent<{ height?: number } | null>) => {
      const frame = stage.querySelector("iframe")
      if (origin === BLUESKY_ORIGIN && source === frame?.contentWindow && data?.height) onLoaded()
    },
    { signal },
  )
  stage.innerHTML = html
  window.bluesky?.scan?.(stage)
}

async function startReddit({ stage, html, onLoaded, signal }: LiveCardArgs): Promise<void> {
  window.addEventListener(
    "message",
    ({ origin, source, data }: MessageEvent<unknown>) => {
      const frame = stage.querySelector("iframe")
      if (
        origin === REDDIT_ORIGIN &&
        source === frame?.contentWindow &&
        typeof data === "string" &&
        data.includes("resize.embed")
      ) {
        onLoaded()
      }
    },
    { signal },
  )
  stage.innerHTML = html
  // Reddit's script has no function to call: it converts what's on the page each time it runs.
  await runScript(`${REDDIT_ORIGIN}/widgets.js`)
}

async function startTwitter({ stage, html, onLoaded, signal }: LiveCardArgs): Promise<void> {
  await runScriptOnce("https://platform.twitter.com/widgets.js")
  if (signal.aborted) return

  const { events, widgets } = window.twttr ?? {}
  const onRendered = ({ target }: { target?: Node }) => {
    // X says "rendered" for a post it can't show too, but leaves our markup beside it.
    if (!target || !stage.contains(target)) return
    if (stage.querySelector("blockquote")) stage.replaceChildren()
    else onLoaded()
  }
  events?.bind?.("rendered", onRendered)
  signal.addEventListener("abort", () => events?.unbind?.("rendered", onRendered))
  stage.innerHTML = html
  widgets?.load?.(stage)
}

const START: Record<LivePlatform, (args: LiveCardArgs) => Promise<void>> = {
  bluesky: startBluesky,
  reddit: startReddit,
  twitter: startTwitter,
}

/**
 * Has the platform draw its live card in `stage`. `onLoaded` never runs when the platform is
 * blocked or down, or says the post is gone. Returns a function that abandons the card.
 */
export function startLiveCard(
  platform: LivePlatform,
  args: Omit<LiveCardArgs, "signal">,
): () => void {
  const controller = new AbortController()
  START[platform]({ ...args, signal: controller.signal }).catch(() => args.stage.replaceChildren())
  return () => {
    controller.abort()
    args.stage.replaceChildren()
  }
}
