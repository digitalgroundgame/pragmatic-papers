import { getGlobal } from "@/data/globals"

/**
 * Which plugin switches (System → Plugins) are on here, as `{ switches: { <slug>: boolean } }`.
 * The Plugins global is admin-only, but what its switches turn on is visible to readers
 * anyway, so this answers only the on/off map. `.github/workflows/experiments-report.yml`
 * reads it on staging and production. Never cached at the edge, so it follows a save at once.
 */
export const dynamic = "force-dynamic"

export async function GET(): Promise<Response> {
  const { switches } = await getGlobal("plugins")
  const map = Object.fromEntries(
    Object.entries(switches ?? {}).filter(
      (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
    ),
  )
  return Response.json({ switches: map }, { headers: { "Cache-Control": "no-store" } })
}
