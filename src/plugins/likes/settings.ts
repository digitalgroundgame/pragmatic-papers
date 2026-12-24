import type { GlobalConfig, GlobalSlug, PayloadRequest } from "payload"

import { SETTINGS_SLUG } from "./constants"
import type { ResolvedLikesConfig } from "./types"

/** The admin's settings for likes. */
export function settingsGlobal(config: ResolvedLikesConfig): GlobalConfig {
  return {
    slug: SETTINGS_SLUG,
    label: "Like settings",
    admin: { group: "System" },
    access: { read: config.admins, update: config.admins },
    fields: [
      {
        name: "showCounts",
        label: "Show readers how many likes an article has",
        type: "checkbox",
        defaultValue: false,
        admin: {
          description: `Off, readers can still like articles, and only an article's writers and narrator, and the editors, see the number, on its Stats tab. On, the number shows to everyone once ${config.showCountFrom} people like the article.`,
        },
      },
    ],
  }
}

/** Whether readers see how many likes an article has. */
export async function showsCounts(req: PayloadRequest): Promise<boolean> {
  const saved = (await req.payload.findGlobal({
    slug: SETTINGS_SLUG as GlobalSlug,
    depth: 0,
    overrideAccess: true,
    req,
  })) as { showCounts?: unknown }
  return saved.showCounts === true
}
