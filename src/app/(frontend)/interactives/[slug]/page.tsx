import type { Metadata } from "next"
import { draftMode } from "next/headers"
import React from "react"

import { Sources } from "@/plugins/interactives/Sources"
import { LAYOUT_TOOL_NOTES } from "@/plugins/interactives/engine/layoutTools"
import { MAP_SHORTCUTS } from "@/plugins/interactives/engine/shortcuts"
import { interactivePath } from "@/plugins/interactives/collections/InteractiveSnapshots/tag"
import { LivePreviewListener } from "@/components/LivePreviewListener"
import { PayloadRedirects } from "@/components/PayloadRedirects"
import RichText from "@/components/RichText"
import { Separator } from "@/components/ui/separator"
import { InteractiveDrilldown } from "@/plugins/interactives/InteractiveDrilldown"
import { loadInteractiveOverview, queryInteractiveBySlug } from "@/data/interactives"
import { getPayloadClient } from "@/data/payload"
import { drilldownMeta } from "@/plugins/interactives/meta"
import { profileKind } from "@/plugins/interactives/profiles"
import { WhipCountPage } from "@/plugins/interactives/whip-count/WhipCountPage"
import { whipCountMeta } from "@/plugins/interactives/whip-count/meta"
import { generateMeta } from "@/utilities/generateMeta"
import { Breadcrumbs } from "@/components/Breadcrumbs"
import { BetaBadge } from "@/components/BetaBadge"

// Explicit, not left to Next's dynamic-API bailout: this page was never meant to hold a Full
// Route Cache entry (see revalidateInteractive.ts / revalidateSnapshot.ts). Declaring it here
// means revalidateTag/revalidatePath can never trigger an out-of-request regeneration attempt
// for it — the DynamicServerError (DYNAMIC_SERVER_USAGE)
// that kept surfacing to real visitors even after those hooks stopped calling revalidatePath.
export const dynamic = "force-dynamic"

interface Args {
  params: Promise<{ slug?: string }>
}

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug = "" } = await paramsPromise
  const interactive = await queryInteractiveBySlug(slug)
  const meta = await generateMeta({ doc: interactive, canonicalPath: interactivePath(slug) })
  if (!interactive) return meta
  if (profileKind(interactive.profile) === "whip-count") {
    return whipCountMeta(await getPayloadClient(), meta, interactive, slug)
  }
  return drilldownMeta(meta, interactive, slug, await loadInteractiveOverview(interactive))
}

const dataDate = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

/**
 * A long-lived interactive page. A whip count draws its count (`WhipCountPage`); a map,
 * below, is the rest of this function. The editorial frame — title, standfirst, sources — comes
 * from the `interactives` document; the map comes from the code-owned profile it names and
 * the published snapshot of its data feed (the newest draft in preview). Regions load lazily
 * from `./regions/[regionId]`, composed the same way.
 */
export default async function InteractivePage({
  params: paramsPromise,
}: Args): Promise<React.ReactNode> {
  const { isEnabled: draft } = await draftMode()
  const { slug = "" } = await paramsPromise
  const url = interactivePath(slug)
  const interactive = await queryInteractiveBySlug(slug)

  if (!interactive) return <PayloadRedirects url={url} />

  const crumbs = [
    { name: "Interactives", path: "/interactives" },
    { name: interactive.title, path: url },
  ]

  if (profileKind(interactive.profile) === "whip-count") {
    return (
      <>
        <Breadcrumbs fullWidth items={crumbs} />
        <div className="container pt-8 pb-16">
          <PayloadRedirects disableNotFound url={url} />
          {draft && <LivePreviewListener />}
          <WhipCountPage payload={await getPayloadClient()} interactive={interactive} />
        </div>
      </>
    )
  }

  const composed = await loadInteractiveOverview(interactive)
  // Parked: the overview pane stays empty until the reader picks something, the same as every
  // other unselected state, rather than landing on a filled-in SCOTUS bench. The profile still
  // composes one (see `federalCourtsProfile.summary`). To bring it back, set this to
  // `renderSummary(interactive.profile, composed.summary)` from `@/plugins/interactives/summaryViews`;
  // importing that while it's parked would only ship the unused view.
  const summary: React.ReactNode = undefined

  return (
    <>
      <Breadcrumbs fullWidth items={crumbs} />
      <div className="container pt-8 pb-16">
        <PayloadRedirects disableNotFound url={url} />
        {draft && <LivePreviewListener />}

        <header className="max-w-3xl">
          <p className="text-brand-text font-serif text-xs font-semibold tracking-widest uppercase">
            Interactive
          </p>
          <h1 className="mt-2">
            {interactive.title}
            <BetaBadge feature="interactives" />
          </h1>
          <RichText data={interactive.intro} enableGutter={false} className="mt-4" />
          {composed && (
            <p data-interactive-meta="" className="text-muted-foreground mt-4 text-sm">
              Data as of{" "}
              <time dateTime={composed.generatedAt}>
                {dataDate.format(new Date(composed.generatedAt))}
              </time>
              {" · "}synced from {composed.source.name}
              {composed.metaLine ? ` · ${composed.metaLine}` : ""}
            </p>
          )}
        </header>

        <Separator className="my-6" />

        {composed ? (
          <InteractiveDrilldown
            composed={composed}
            emptyHint="Select a court on the map or from the list to see who sits on its bench."
            searchLabel="Search judges"
            summary={summary}
          />
        ) : (
          <p
            data-interactive-empty
            className="border-border text-muted-foreground my-8 rounded-sm border border-dashed p-8 text-center text-sm"
          >
            {draft
              ? "No data snapshot has been synced for this interactive yet. Run the sync from Snapshots (under Interactives) in the admin, then reload this preview."
              : "This interactive has no published data yet."}
          </p>
        )}

        <Sources
          sources={interactive.sources}
          notes={[...MAP_SHORTCUTS, ...LAYOUT_TOOL_NOTES]}
          className="mt-4"
        />
      </div>
    </>
  )
}
