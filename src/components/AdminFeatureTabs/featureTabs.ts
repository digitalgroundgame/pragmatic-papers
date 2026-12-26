import type { CollectionConfig, CollectionSlug, Plugin } from "payload"

/** The collections that make up one feature. The first has the feature's card and sidebar link. */
export type Feature = [CollectionSlug, ...CollectionSlug[]]

/**
 * Gives each feature one entry in the admin however many collections it keeps: the rest leave
 * the sidebar and dashboard (their pages stay), and tabs above every list lead to the others. A
 * feature's collections should share a read rule, since the tabs don't check it.
 */
export const featureTabs =
  (features: Feature[]): Plugin =>
  (config) => {
    const known = new Set(config.collections?.map(({ slug }) => slug))
    for (const slug of features.flat()) {
      if (!known.has(slug)) throw new Error(`featureTabs names no collection: "${slug}".`)
    }
    return {
      ...config,
      collections: config.collections?.map((collection): CollectionConfig => {
        const feature = features.find((slugs) => slugs.some((slug) => slug === collection.slug))
        if (!feature) return collection
        const { admin } = collection
        return {
          ...collection,
          admin: {
            ...admin,
            ...(collection.slug !== feature[0] && { group: false }),
            components: {
              ...admin?.components,
              beforeList: [
                {
                  path: "@/components/AdminFeatureTabs#AdminFeatureTabs",
                  serverProps: { feature },
                },
                ...(admin?.components?.beforeList ?? []),
              ],
            },
          },
        }
      }),
    }
  }
