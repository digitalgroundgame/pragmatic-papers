import { RESET_STORY_ARGS, UPDATE_STORY_ARGS } from "storybook/internal/core-events"

/**
 * Docs-page parameters that render a story in an iframe of its own, for a story
 * that changes something the whole document shares.
 *
 * The docs page renders every story of a file inline in one document. So when
 * each story's `beforeEach` stubs `window.fetch`, the last stub answers them
 * all (a list that should load shows an error, or nothing), and one story's
 * `globals: { theme: "dark" }` puts `dark` on <html> and turns the light
 * stories beside it dark. In its own iframe a story has its own window and its
 * own <html>.
 *
 * Put it on the meta when every story stubs `fetch`, or on the one story that
 * sets its own theme. A file whose meta sets the theme needs nothing: all its
 * stories agree.
 */
export function isolatedDocs(height: string): {
  docs: { story: { inline: false; height: string } }
} {
  return { docs: { story: { inline: false, height } } }
}

type Listener = (payload: unknown) => void

interface ControlsChannel {
  on(event: string, listener: Listener): void
  listeners(event: string): Listener[] | undefined
}

/**
 * Makes the docs page's controls work on a story in an iframe of its own. Storybook changes only
 * the page's copy of the story's args, which the iframe never hears about.
 *
 * It calls the iframe's listeners rather than emitting on its channel, which posts back to this
 * page and would go round forever.
 */
export function sendControlsToIframes(channel: ControlsChannel): void {
  for (const event of [UPDATE_STORY_ARGS, RESET_STORY_ARGS]) {
    channel.on(event, (payload) => {
      const { storyId } = payload as { storyId: string }
      // The file's first story is on the page twice, at the top and in the list.
      const frames = document.querySelectorAll<HTMLIFrameElement>(`iframe[id="iframe--${storyId}"]`)
      for (const frame of frames) {
        const story = frame.contentWindow as
          (Window & { __STORYBOOK_ADDONS_CHANNEL__?: ControlsChannel }) | null
        story?.__STORYBOOK_ADDONS_CHANNEL__?.listeners(event)?.forEach((listen) => listen(payload))
      }
    })
  }
}
