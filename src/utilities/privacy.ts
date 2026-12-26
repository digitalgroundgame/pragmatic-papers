import type { Config, Payload } from "payload"

/** One kind of personal data a feature collects. Each part is a sentence readers will see. */
export interface DataUse {
  /** What it is, as a short label: "Your comments". */
  data: string
  /** What's collected, and why. */
  purpose: string
  /** Where it's kept, who else gets it, and who can see it. */
  stored: string
  /** How long it's kept. */
  kept: string
  /** How someone sees, changes or deletes it. */
  control: string
}

export interface BrowserStorage {
  /** The cookie's name, or the `localStorage` key's. */
  name: string
  purpose: string
  /** How long it lasts: "30 days". */
  lasts: string
}

/** What a plugin, or the site itself, collects about people. */
export interface PrivacyDeclaration {
  /** What readers call the feature, where that isn't the plugin's name. */
  title?: string
  /** What's collected about readers. */
  readers?: readonly DataUse[]
  /** What's collected about the people who work on the site. */
  staff?: readonly DataUse[]
  /** Cookies and `localStorage` it sets in a browser. */
  storage?: readonly BrowserStorage[]
}

/** For a plugin that collects nothing about anyone. */
export const NO_PERSONAL_DATA: PrivacyDeclaration = {}

/** A declaration, with the plugin or service it's about. */
export interface DeclaredPrivacy {
  /** The plugin's slug, or the service's. */
  slug: string
  /** Its name. */
  name: string
  privacy: PrivacyDeclaration
  /** Whether it's on: it collects nothing while it's off. Always on, when unset. */
  enabled?: boolean | ((payload: Payload) => boolean | Promise<boolean>)
}

const KEY = "privacy"

/** Every declaration in the config, in the order the plugins ran. */
export const declaredPrivacy = (config: Pick<Config, "custom">): DeclaredPrivacy[] => {
  const list: unknown = config.custom?.[KEY]
  return Array.isArray(list) ? (list as DeclaredPrivacy[]) : []
}

/**
 * Adds a plugin's declaration to the config. `registerPlugin` calls it with the manifest's
 * `privacy`. A plugin made with Payload's own `definePlugin` calls it on the config it returns:
 *
 *     definePlugin({
 *       slug: "polls",
 *       plugin: ({ config }) => declarePrivacy(config, { slug: "polls", name: "Polls", privacy }),
 *     })
 */
export const declarePrivacy = (config: Config, declaration: DeclaredPrivacy): Config => ({
  ...config,
  custom: { ...config.custom, [KEY]: [...declaredPrivacy(config), declaration] },
})
