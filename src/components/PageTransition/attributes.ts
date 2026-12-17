import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"

/**
 * The root element's switch for page transitions: globals.css stills every view transition
 * unless `<html>` has `data-page-transitions`, so the morphs only play while the
 * `pageTransitions` experiment is on.
 */
export async function pageTransitionsAttributes(): Promise<{ "data-page-transitions"?: "" }> {
  return (await isExperimentEnabled("pageTransitions")) ? { "data-page-transitions": "" } : {}
}
