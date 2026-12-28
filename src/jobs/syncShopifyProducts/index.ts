import type { TaskConfig } from "payload"

import { revalidateTag } from "next/cache"

import { MERCH_TAG } from "@/collections/Merch/tag"
import {
  didChange,
  fetchShopifyProducts,
  readShopifyEnv,
  storefrontEndpoint,
  syncBlockedReason,
  syncProducts,
} from "./logic"

/**
 * Pull the Shopify catalogue into `merch` so Merch blocks render
 * prices and availability from the store instead of hand-typed rows.
 *
 * Once a day: the catalogue changes a few times a season, and each run
 * writes `lastSyncedAt` on every product whether or not the store changed.
 * An editor who just changed something runs it from the admin's Sync
 * Shopify button (`/merch/sync`). Until the next run a card can miss a
 * product selling out or a price change; the store's own page is right.
 *
 * Off a deployed site a run does nothing (`syncBlockedReason`).
 */
export const syncShopifyProductsTask: TaskConfig<"syncShopifyProducts"> = {
  slug: "syncShopifyProducts",
  label: "Sync Shopify Merch Products",
  retries: { attempts: 2, backoff: { type: "exponential", delay: 60_000 } },
  schedule: [
    {
      // 10:00 UTC, the middle of the night in the US.
      cron: "0 10 * * *",
      queue: "default",
    },
  ],
  outputSchema: [
    { name: "created", type: "number", required: true },
    { name: "updated", type: "number", required: true },
    { name: "archived", type: "number", required: true },
    { name: "unchanged", type: "number", required: true },
  ],
  handler: async ({ req }) => {
    const { payload } = req
    const log = payload.logger
    const startedAt = Date.now()
    const empty = { created: 0, updated: 0, archived: 0, unchanged: 0 }

    log.info("[merch-sync] === starting Shopify product sync ===")

    const blocked = syncBlockedReason()
    if (blocked) {
      log.warn(`[merch-sync] ${blocked} — skipping run`)
      return { output: empty }
    }

    const config = readShopifyEnv()
    if (!config) {
      // A deploy without store credentials (a preview, say) keeps the products it has.
      log.warn(
        "[merch-sync] SHOPIFY_STORE_DOMAIN / SHOPIFY_STOREFRONT_ACCESS_TOKEN / SHOPIFY_API_VERSION missing or unparseable — skipping run",
      )
      return { output: empty }
    }

    log.debug(`[merch-sync] step 1/3: fetching catalogue from ${storefrontEndpoint(config)}`)
    const nodes = await fetchShopifyProducts(config, log)
    log.debug(`[merch-sync]   fetched ${nodes.length} products`)

    log.debug("[merch-sync] step 2/3: upserting products and archiving delistings")
    const syncedAt = new Date().toISOString()
    const counts = await syncProducts(payload, nodes, syncedAt, log)

    log.debug("[merch-sync] step 3/3: revalidating cached product queries")
    if (didChange(counts)) {
      try {
        revalidateTag(MERCH_TAG, "max")
        log.debug("[merch-sync]   catalogue changed — dropped the merch cache")
      } catch (err) {
        // `revalidateTag` wants a request scope, and the scheduled run happens
        // on a background timer. A stale cache until the next editorial save is
        // survivable; failing the whole sync over it is not, since the rows are
        // already written by this point.
        log.warn(
          `[merch-sync]   catalog changed but revalidation failed: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
    } else {
      // Revalidating on every run would drop every page embedding a Merch
      // block, on a schedule, to render byte-identical output.
      log.debug("[merch-sync]   nothing changed — left the cache alone")
    }

    const elapsedMs = Date.now() - startedAt
    log.info(
      `[merch-sync] === done — ${counts.created} created, ${counts.updated} updated, ${counts.archived} archived, ${counts.unchanged} unchanged in ${(elapsedMs / 1000).toFixed(1)}s ===`,
    )

    return { output: counts }
  },
}
