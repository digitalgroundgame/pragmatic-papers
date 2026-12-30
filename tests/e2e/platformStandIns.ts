import type { Page } from "@playwright/test"

/** Text each stand-in card shows in place of the real post. */
export const LIVE_CARD = {
  bluesky: "Live Bluesky card",
  reddit: "Live Reddit card",
  twitter: "Live X card",
} as const

/** Height of every stand-in card, well over the saved text's. */
export const LIVE_CARD_HEIGHT = 640

const html = (text: string, script = "") =>
  `<!doctype html><title>${text}</title><p>${text}</p><script>${script}</script>`

// Each script does what the platform's own does to the page: Bluesky and Reddit swap the
// blockquote for a frame at once and size it when the frame reports its height; X adds the
// card first, removes the blockquote after, then announces it. Bluesky and X convert the
// whole page as they load. The frames report from `requestAnimationFrame`, which doesn't run
// in a frame that's scrolled out of view.
const BLUESKY_SCRIPT = `
  const scan = (root = document) => {
    for (const quote of root.querySelectorAll("[data-bluesky-uri]")) {
      const frame = document.createElement("iframe")
      frame.dataset.blueskyId = "id" + Math.random()
      frame.style.width = "100%"
      frame.src = "https://embed.bsky.app/embed/post?id=" + frame.dataset.blueskyId
      quote.replaceWith(frame)
    }
  }
  window.bluesky = { scan }
  addEventListener("message", ({ origin, data }) => {
    if (origin !== "https://embed.bsky.app") return
    document.querySelector('[data-bluesky-id="' + data.id + '"]').style.height = data.height + "px"
  })
  scan()`

const REDDIT_SCRIPT = `
  for (const quote of document.querySelectorAll(".reddit-embed-bq")) {
    const frame = document.createElement("iframe")
    frame.src = "https://embed.reddit.com/r/post"
    addEventListener("message", ({ source, data }) => {
      if (source === frame.contentWindow) frame.height = JSON.parse(data).data
    })
    quote.replaceWith(frame)
  }`

const TWITTER_SCRIPT = `
  const listeners = []
  const load = (root = document) => {
    for (const quote of root.querySelectorAll("blockquote.twitter-tweet")) {
      const card = document.createElement("div")
      card.style.height = "${LIVE_CARD_HEIGHT}px"
      card.textContent = "${LIVE_CARD.twitter}"
      quote.before(card)
      requestAnimationFrame(() => {
        quote.remove()
        for (const listener of listeners) listener({ target: card })
      })
    }
  }
  window.twttr = {
    events: { bind: (name, listener) => listeners.push(listener), unbind: () => {} },
    widgets: { load },
  }
  load()`

/**
 * Answers for the platforms, so a test can watch saved posts become live cards without
 * reaching one. Every other request off the site is aborted. Returns the URLs asked for.
 */
export async function standInForPlatforms(
  page: Page,
  origin: string,
  { blueskyPostDeleted = false } = {},
): Promise<string[]> {
  const requested: string[] = []
  const report = (message: string) =>
    `requestAnimationFrame(() => parent.postMessage(${message}, "*"))`

  await page.route(
    (url) => url.origin !== origin,
    (route) => {
      const url = new URL(route.request().url())
      requested.push(url.href)
      const script = (body: string) => route.fulfill({ contentType: "text/javascript", body })
      const frame = (body: string) => route.fulfill({ contentType: "text/html", body })

      switch (url.origin + url.pathname) {
        case "https://embed.bsky.app/oembed":
          return route.fulfill({
            status: blueskyPostDeleted ? 404 : 200,
            headers: { "access-control-allow-origin": "*" },
            json: {},
          })
        case "https://embed.bsky.app/static/embed.js":
          return script(BLUESKY_SCRIPT)
        case "https://embed.bsky.app/embed/post":
          return frame(
            html(
              LIVE_CARD.bluesky,
              report(
                `{ id: new URLSearchParams(location.search).get("id"), height: ${LIVE_CARD_HEIGHT} }`,
              ),
            ),
          )
        case "https://embed.reddit.com/widgets.js":
          return script(REDDIT_SCRIPT)
        case "https://embed.reddit.com/r/post":
          return frame(
            html(
              LIVE_CARD.reddit,
              report(`JSON.stringify({ type: "resize.embed", data: ${LIVE_CARD_HEIGHT} })`),
            ),
          )
        case "https://platform.twitter.com/widgets.js":
          return script(TWITTER_SCRIPT)
        default:
          return route.abort()
      }
    },
  )
  return requested
}
