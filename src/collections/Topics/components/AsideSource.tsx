import type { UIFieldServerProps } from "payload"

import { DEFAULT_ASIDES } from "@/blocks/Panel/aside"
import { PANEL_SOURCES } from "@/blocks/Panel/config"

import type { InheritedPanel } from "./AsideSourceNote"
import { AsideSourceToggle } from "./AsideSourceToggle"

/** A panel's name in the admin: the heading an editor gave it, else its source's. */
const panelName = (panel: { source: string; title?: string | null }): string =>
  panel.title ||
  (PANEL_SOURCES.find(({ value }) => value === panel.source)?.label ?? panel.source).replace(
    / \(.*\)$/,
    "",
  )

/**
 * The top of a topic's Aside tab: whether the topic shows the Topics page's panels or its own,
 * and the button that switches. Reads the published Topics page, as readers get it.
 */
export async function AsideSource({ payload }: UIFieldServerProps): Promise<React.ReactNode> {
  const { docs } = await payload.find({
    collection: "pages",
    where: { key: { equals: "topics" } },
    limit: 1,
    pagination: false,
    depth: 0,
    select: { template: true, _status: true },
  })
  const page = docs[0]
  const published = page?._status === "published"
  const inherited: readonly { source: string; title?: string | null }[] = published
    ? (page.template?.aside ?? [])
    : DEFAULT_ASIDES.topic
  const panels: InheritedPanel[] = inherited.map((panel) => ({
    source: panel.source,
    title: panel.title ?? null,
    name: panelName(panel),
  }))
  return (
    <AsideSourceToggle
      panels={panels}
      from={published ? "page" : "defaults"}
      pageHref={page ? `/admin/collections/pages/${page.id}` : null}
    />
  )
}
