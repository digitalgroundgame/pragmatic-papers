import type { CheckboxField, GlobalConfig } from "payload"
import type { BetaNote } from "@/utilities/registerPlugin"
import { isAdmin } from "@/access/roles"
import { revalidateSiteSettings } from "./hooks/revalidateSiteSettings"

/**
 * An experiment's checkbox, shown as an on/off switch in the admin. `beta` marks what it adds
 * for readers with a flask (`BetaBadge`), as a beta plugin's manifest does.
 */
function experimentField({
  beta,
  ...field
}: Omit<CheckboxField, "type"> & { beta?: BetaNote }): CheckboxField {
  return {
    ...field,
    type: "checkbox",
    ...(beta && { custom: { ...field.custom, beta } }),
    admin: {
      ...field.admin,
      components: {
        Field: "@/globals/SiteSettings/components/ExperimentSwitchField#ExperimentSwitchField",
      },
    },
  }
}

/**
 * An experiment whose switch moved to its plugin on System → Plugins. Hidden, and read by
 * nothing, but kept so a deploy's old container can still read its column. Delete these
 * fields and this helper when #1307 closes.
 */
function movedToPlugins(field: Omit<CheckboxField, "type">): CheckboxField {
  return { ...field, type: "checkbox", admin: { ...field.admin, hidden: true } }
}

export const SiteSettings: GlobalConfig = {
  slug: "site-settings",
  label: "Settings",
  access: {
    read: () => true,
    update: ({ req: { user } }) => isAdmin(user),
  },
  admin: {
    group: "System",
    hidden: ({ user }) => !isAdmin(user),
  },
  fields: [
    {
      name: "experiments",
      type: "group",
      admin: {
        description:
          "Beta features, switched on per environment: staging and production each keep their own settings. Off means readers can't reach the feature here.",
      },
      fields: [
        experimentField({
          name: "feed",
          label: "Vertical article feed",
          defaultValue: false,
          beta: { info: "The feed is in beta: we're still trying it out, so it may change." },
          admin: { description: "The full-screen article feed at /feed and its header button." },
        }),
        experimentField({
          name: "interactives",
          label: "Interactive pages",
          defaultValue: false,
          beta: {
            info: "Interactive pages are in beta: we're still trying them out, so they may change.",
          },
          admin: {
            description:
              "Interactive pages at /interactives/<slug>, their sitemap and the daily data sync.",
          },
        }),
        movedToPlugins({
          name: "docs",
          label: "Help docs",
          defaultValue: false,
          admin: {
            description:
              "The help docs at /docs, their sitemap, and their items in the notifications bell. Staff can write docs in the admin either way.",
          },
        }),
        movedToPlugins({
          name: "notifications",
          label: "Notifications bell",
          defaultValue: false,
          admin: { description: "The bell beside the avatar in the admin header." },
        }),
        movedToPlugins({
          name: "tours",
          label: "Guided tours",
          defaultValue: false,
          admin: {
            description:
              "Guided tours of the admin, and the Show me buttons that start them in the bell and on help docs.",
          },
        }),
        movedToPlugins({
          name: "sso",
          label: "Single sign-on",
          defaultValue: false,
          admin: {
            description:
              "“Sign in with Google” and “Sign in with Discord” on the admin's login page, for people who already have an account here. Each provider also needs its credentials (System → Integrations).",
          },
        }),
        experimentField({
          name: "tableOfContents",
          label: "Article table of contents",
          // On by default, unlike the other experiments: readers get it unless
          // an environment switches it off.
          defaultValue: true,
          admin: {
            description:
              "The table of contents in an article's sidebar and its hero button, on articles with “Show table of contents” ticked.",
          },
        }),
      ],
    },
    {
      name: "articles",
      type: "group",
      label: "Articles",
      fields: [
        {
          name: "footnoteMarkers",
          label: "Footnote markers",
          type: "select",
          required: true,
          defaultValue: "brackets",
          options: [
            { label: "[1] (square brackets)", value: "brackets" },
            { label: "1 (number only)", value: "number" },
            { label: "(1) (parentheses)", value: "parens" },
          ],
          admin: {
            description:
              "How a footnote's marker reads in an article's text. The Sources list below the article shows plain numbers either way, and feeds keep [1].",
          },
        },
      ],
    },
  ],
  hooks: {
    afterChange: [revalidateSiteSettings],
  },
}
