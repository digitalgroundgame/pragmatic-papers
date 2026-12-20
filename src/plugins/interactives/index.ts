import type { CollectionConfig } from "payload"

import { registerPlugin } from "@/utilities/registerPlugin"

import { snapshotsCollection } from "./collections/InteractiveSnapshots"
import { interactivesCollection } from "./collections/Interactives"
import { syncInteractiveDataTask } from "./jobs/syncInteractiveData"
import type { InteractivesPluginConfig } from "./types"

export type { InteractivesPluginConfig, ReadersChange } from "./types"

/** `added` placed after the collection named `after`, or last when there's none. */
function insertAfter(
  collections: CollectionConfig[],
  after: string | undefined,
  added: CollectionConfig[],
): CollectionConfig[] {
  const at = after ? collections.findIndex((collection) => collection.slug === after) : -1
  if (at === -1) return [...collections, ...added]
  return [...collections.slice(0, at + 1), ...added, ...collections.slice(at + 1)]
}

/**
 * Interactive pages at `/interactives/<slug>`: drilldown maps fed by a researcher's data feed,
 * and whip counts. Editors write the words in Interactives; the data lives in Snapshots, which
 * the daily sync, pushes and editors keep current. The pages themselves are the site's routes,
 * which read through `load.ts`.
 */
export const interactivesPlugin = registerPlugin<InteractivesPluginConfig>({
  slug: "interactives",
  manifest: {
    name: "Interactives",
    source: "src/plugins/interactives",
    description:
      "Interactive pages: maps that open into their regions and records, fed daily by a researcher's data, and whip counts. Editors work in Interactives → Interactives and Snapshots.",
  },
  plugin: ({ config, plugins: _plugins, ...options }) => ({
    ...config,
    collections: insertAfter(config.collections ?? [], options.after, [
      interactivesCollection(options),
      snapshotsCollection(options),
    ]),
    jobs: {
      ...config.jobs,
      tasks: [...(config.jobs?.tasks ?? []), syncInteractiveDataTask(options.enabled)],
    },
  }),
})
