import { isPublishedOrStaff } from "@/access/policies"
import { isAdmin, isEditor } from "@/access/roles"
import { link } from "@/fields/link"
import { populatePublishedAt } from "@/hooks/populatePublishedAt"
import { revalidateForReaders } from "@/hooks/revalidateForReaders"
import type { InteractivesPluginConfig } from "@/plugins/interactives"

/** How the site sets up `interactivesPlugin`: its roles, link field and caches. */
export const interactivesOptions: InteractivesPluginConfig = {
  // The `interactives` experiment, read straight from the global: the daily sync runs with no
  // request scope for `isExperimentEnabled`'s cache. Pages check it in `@/data/interactives`.
  enabled: async (payload) =>
    (await payload.findGlobal({ slug: "site-settings", depth: 0, overrideAccess: true }))
      .experiments?.interactives === true,
  isEditor,
  isAdmin,
  readAccess: isPublishedOrStaff,
  sourceLinkField: link({
    label: "Source",
    component: {
      type: { defaultValue: "custom" },
      label: { label: "Name" },
      variant: { admin: { hidden: true } },
    },
  }),
  interactiveBeforeChange: [populatePublishedAt],
  onReadersChange: revalidateForReaders,
  // In the admin's list, after Pages, where the Interactives group has always been.
  after: "pages",
}
