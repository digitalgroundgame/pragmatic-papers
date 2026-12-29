import type { CollectionBeforeDeleteHook, CollectionConfig } from "payload"

import { addSettingsTab } from "@/utilities/addSettingsTab"
import { isPluginOn, registerPlugin } from "@/utilities/registerPlugin"
import { startWithUsersDefault } from "@/utilities/startWithUsersDefault"

import { allowLikesField, defaultAllowLikesField } from "./allowLikes"
import { likesCollection } from "./collection"
import { ALLOW_LIKES_FIELD, DEFAULT_ALLOW_LIKES_FIELD, DEFAULT_SHOW_COUNT_FROM } from "./constants"
import { likesEndpoints } from "./endpoints/likes"
import { deleteArticlesLikes, deleteUsersLikes } from "./hooks/deleteLikes"
import { settingsTab } from "./settings"
import type { LikesPluginConfig, ResolvedLikesConfig } from "./types"

export { allowsLikes } from "./allowLikes"
export { countLikes } from "./likes"
export type { Likes, LikesPluginConfig, MyLikes } from "./types"

/**
 * Likes on articles, from signed-in readers. The plugin doesn't sign anyone in: `currentUser`
 * says who is asking. Pages don't render likes; they load them from `/api/likes/:id`.
 */
export const likesPlugin = registerPlugin<LikesPluginConfig>({
  slug: "likes",
  manifest: {
    name: "Likes",
    source: "src/plugins/likes",
    description:
      "A Like button under each article for signed-in readers. Writers can turn it off on their own articles; admins choose in System → Settings whether readers see the number.",
    beta: { info: "Likes are in beta: we're still trying them out, so they may change." },
    switch: {
      label: "Likes",
      description:
        "The Like button under each article. Needs Single sign-on and Comments on too, since readers make their accounts through them.",
      defaultValue: false,
    },
    privacy: {
      readers: [
        {
          data: "Your likes",
          purpose: "Which articles you like and when, to count them and show you yours.",
          stored:
            "Kept in our database. Readers only ever see the number. Our admins can see who liked what.",
          kept: "Until you take the like back or delete your account.",
          control: "Press Like again to take it back.",
        },
      ],
    },
  },
  plugin: ({ config, plugins: _plugins, ...options }) => {
    const likes: ResolvedLikesConfig = {
      targetSlug: "articles",
      usersSlug: "users",
      settingsSlug: "site-settings",
      writes: () => true,
      showCountFrom: DEFAULT_SHOW_COUNT_FROM,
      ...options,
      enabled: (payload) => isPluginOn(options.enabled, payload),
    }
    const withHook = (
      existing: CollectionConfig,
      hook: CollectionBeforeDeleteHook,
    ): CollectionConfig => ({
      ...existing,
      hooks: { ...existing.hooks, beforeDelete: [...(existing.hooks?.beforeDelete ?? []), hook] },
    })
    return {
      ...addSettingsTab(config, likes.settingsSlug, settingsTab(likes)),
      collections: [
        ...(config.collections ?? []).map((existing) => {
          if (existing.slug === likes.targetSlug) {
            const target = withHook(existing, deleteArticlesLikes)
            const start = startWithUsersDefault({
              field: ALLOW_LIKES_FIELD,
              userField: DEFAULT_ALLOW_LIKES_FIELD,
              usersSlug: likes.usersSlug,
            })
            return {
              ...target,
              fields: [...target.fields, allowLikesField(likes)],
              hooks: {
                ...target.hooks,
                beforeOperation: [...(target.hooks?.beforeOperation ?? []), start],
              },
            }
          }
          if (existing.slug === likes.usersSlug) {
            const users = withHook(existing, deleteUsersLikes)
            return { ...users, fields: [...users.fields, defaultAllowLikesField(likes)] }
          }
          return existing
        }),
        likesCollection(likes),
      ],
      endpoints: options.disabled
        ? config.endpoints
        : [...(config.endpoints ?? []), ...likesEndpoints(likes)],
    }
  },
})
