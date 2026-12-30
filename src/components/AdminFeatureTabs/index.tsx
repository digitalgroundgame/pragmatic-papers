import type { ListViewServerPropsOnly } from "payload"

import { Link } from "@payloadcms/ui/elements/Link"

import type { Feature } from "./featureTabs"

import "./AdminFeatureTabs.css"

type Props = Pick<ListViewServerPropsOnly, "collectionConfig" | "payload"> & {
  feature: Feature
}

/** The lists of one feature's collections, as tabs above each (`featureTabs`). */
export function AdminFeatureTabs({ collectionConfig, feature, payload }: Props): React.ReactNode {
  const { admin } = payload.config.routes
  const [main] = feature
  const labelOf = (slug: Feature[0]): string => {
    const { plural } = payload.collections[slug].config.labels
    return typeof plural === "string" ? plural : slug
  }
  return (
    <nav className="admin-feature-tabs" aria-label={labelOf(main)}>
      {feature.map((slug) => (
        <Link
          key={slug}
          className="admin-feature-tabs__tab"
          href={`${admin === "/" ? "" : admin}/collections/${slug}`}
          aria-current={slug === collectionConfig.slug ? "page" : undefined}
        >
          {labelOf(slug)}
        </Link>
      ))}
    </nav>
  )
}
