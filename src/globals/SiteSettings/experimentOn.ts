import type { Payload, PayloadRequest } from "payload"

import type { Experiment } from "./isExperimentEnabled"

/**
 * Whether an experiment is on, for code the Payload config itself imports (access rules, hooks,
 * the dashboard), where `isExperimentEnabled`'s `@/data` import would loop back into the config.
 */
export async function experimentOn(
  { payload, req }: { payload: Payload; req?: PayloadRequest },
  experiment: Experiment,
): Promise<boolean> {
  const settings = await payload.findGlobal({
    slug: "site-settings",
    depth: 0,
    overrideAccess: true,
    req,
  })
  return settings.experiments?.[experiment] === true
}
