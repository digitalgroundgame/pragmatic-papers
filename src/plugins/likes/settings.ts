import type { PayloadRequest } from "payload"

import type { SettingsTab } from "@/utilities/addSettingsTab"

import { SETTINGS_GROUP } from "./constants"
import type { ResolvedLikesConfig } from "./types"

export function settingsTab(config: ResolvedLikesConfig): SettingsTab {
  return {
    name: SETTINGS_GROUP,
    label: "Likes",
    access: config.admins,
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

export async function showsCounts(
  config: Pick<ResolvedLikesConfig, "settingsSlug">,
  req: PayloadRequest,
): Promise<boolean> {
  const saved = (await req.payload.findGlobal({
    slug: config.settingsSlug,
    depth: 0,
    overrideAccess: true,
    req,
  })) as { [SETTINGS_GROUP]?: { showCounts?: unknown } }
  return saved[SETTINGS_GROUP]?.showCounts === true
}
