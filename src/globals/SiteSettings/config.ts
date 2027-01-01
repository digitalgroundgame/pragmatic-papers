import type { CheckboxField, GlobalConfig } from "payload"
import type { BetaNote } from "@/utilities/registerPlugin"
import { isAdmin } from "@/access/roles"
import { DEFAULT_SITE_NAME } from "@/utilities/siteName"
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

/**
 * An experiment whose feature is gone. Hidden and read by nothing, but kept one release so the
 * previous deploy's container can still read its column (expand/contract). Delete it in
 * the release after, with a migration dropping its column.
 */
function retired(field: Omit<CheckboxField, "type">): CheckboxField {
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
      type: "tabs",
      // Plugins add theirs after these (`addSettingsTab`).
      tabs: [
        {
          label: "General",
          fields: [
            {
              name: "general",
              type: "group",
              label: false,
              fields: [
                {
                  name: "siteName",
                  type: "text",
                  label: "Site name",
                  required: true,
                  defaultValue: DEFAULT_SITE_NAME,
                  admin: {
                    description:
                      "The name search engines, link previews, feeds and emails use. The logo, and text an editor wrote, don't change with it. Google News lists us under this name, so change it there too.",
                  },
                },
              ],
            },
          ],
        },
        {
          label: "Experiments",
          fields: [
            {
              name: "experiments",
              type: "group",
              admin: {
                description:
                  "Beta features, switched on per environment: staging and production each keep their own settings. Off means readers can't reach the feature here.",
              },
              fields: [
                retired({ name: "feed", defaultValue: false }),
                experimentField({
                  name: "newsreel",
                  label: "Newsreel",
                  defaultValue: false,
                  beta: {
                    info: "Newsreel is in beta: we're still trying it out, so it may change.",
                  },
                  admin: {
                    description:
                      "A reel of other articles at the end of every article, above Recommended.",
                  },
                }),
                experimentField({
                  name: "pageTransitions",
                  label: "Page transitions",
                  defaultValue: false,
                  admin: {
                    description:
                      "Opening an article or volume fades the page in. Only where links navigate in place (the Worker), in browsers with view transitions, and never with reduced motion. Off stills the animation; the browser still runs an instant view transition, which only a deploy removes.",
                  },
                }),
                experimentField({
                  name: "staffDashboard",
                  label: "Staff dashboard",
                  defaultValue: false,
                  admin: {
                    description:
                      "The admin dashboard starts each staff member on what their role works with, such as their own articles for writers. Someone who has rearranged their dashboard keeps their own layout.",
                  },
                }),
                experimentField({
                  name: "newsletterPopup",
                  label: "Newsletter popup",
                  defaultValue: false,
                  admin: {
                    description:
                      "Asks readers who aren't signed in to subscribe, in a panel over the bottom of the page that stops scrolling until they answer. It shows after five seconds or a full screen of scrolling, whichever comes first, but not on the first page of a visit from a search engine. Closing it hides it for 30 days. While Campaigns is on, add a newsletter campaign there instead.",
                  },
                }),
                experimentField({
                  name: "campaigns",
                  label: "Campaigns",
                  defaultValue: false,
                  admin: {
                    description:
                      "Editors run popups, and the Campaign blocks on pages, from Site > Campaigns: what each shows, who sees it, where and when. While it's on, every popup comes from there, so the Newsletter popup switch does nothing.",
                  },
                }),
                experimentField({
                  name: "suggestions",
                  label: "Suggestions",
                  defaultValue: false,
                  admin: {
                    description:
                      "Editors can suggest changes to an article, with reasons. Its writers can ask for help with their own, and the two go back and forth until it's fixed. Both hear in the bell, when the Notifications plugin is on.",
                  },
                }),
                experimentField({
                  name: "cardDesigner",
                  label: "Card designer",
                  defaultValue: false,
                  beta: {
                    info: "Designing your card is in beta: we're still trying it out, so it may change.",
                  },
                  admin: {
                    description:
                      "Readers design their own card on their account page, from the pieces in Cards that everyone can use. Off, each card goes back to its background, and the designs are kept.",
                  },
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
          ],
        },
      ],
    },
  ],
  hooks: {
    afterChange: [revalidateSiteSettings],
  },
}
