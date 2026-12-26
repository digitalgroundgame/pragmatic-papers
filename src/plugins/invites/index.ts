import { registerPlugin } from "@/utilities/registerPlugin"

import { invitesCollection } from "./collection"
import { CUSTOM_KEY, resolveInvitesConfig } from "./config"
import { JOIN_PATH } from "./state"
import type { InvitesPluginConfig } from "./types"

export type { InviteRole, InvitesPluginConfig, InviteUser } from "./types"

/**
 * Invite links: staff make an invite for a role in System → Invites and send its link
 * themselves. The link opens a page in the admin, `<admin>/join/<role>/<code>`, that makes the
 * account with that role and signs them in, or adds the role to the account they're signed in
 * to. Each link works once, until it expires or is revoked, and nobody can invite above what
 * `canInvite` allows. Switched off, the page and its form answer as if there were no invite.
 */
export const invitesPlugin = registerPlugin<InvitesPluginConfig>({
  slug: "invites",
  manifest: {
    name: "Invites",
    source: "src/plugins/invites",
    description:
      "Links that create an account with a role (writer, editor, and so on), made in System → Invites and sent by whoever made them.",
    beta: {},
    switch: {
      label: "Invites",
      description:
        "Invite links and the page they open. Links already sent stop working while it's off.",
      defaultValue: false,
    },
    privacy: {
      staff: [
        {
          data: "Your invite",
          purpose:
            "The name and any email address written on the invite, who sent it and when it was accepted, so only the right person can use it.",
          stored: "Kept in our database. Whoever sent the invite and our admins can see it.",
          kept: "Until the invite is deleted.",
          control: "Ask an admin to delete it.",
        },
      ],
    },
  },
  plugin: ({ config, plugins: _plugins, ...options }) => {
    const invites = resolveInvitesConfig(options)
    return {
      ...config,
      // `custom` stays on the server, so the options' functions never reach the client config.
      custom: { ...config.custom, [CUSTOM_KEY]: invites },
      collections: [...(config.collections ?? []), invitesCollection(invites)],
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          views: {
            ...config.admin?.components?.views,
            // Not exact, so Payload treats every page under it as public (`isCustomAdminView`);
            // the view reads the role and code from the rest of the path.
            invite: {
              Component: "@/plugins/invites/exports/rsc#InviteView",
              path: JOIN_PATH,
            },
          },
        },
      },
    }
  },
})
