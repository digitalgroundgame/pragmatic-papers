import { type CardPieces, toCardPieces } from "@/components/Account/cardPieces"

const STAGING = "https://staging.pragmaticpapers.com"

/** Every piece that's out on staging, or null when they can't be read. */
export async function getStagingPieces(): Promise<CardPieces | null> {
  const response = await fetch(`${STAGING}/api/card-pieces?limit=500&depth=0&sort=name`, {
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  if (!response?.ok) return null
  const body = (await response.json().catch(() => null)) as {
    docs?: Parameters<typeof toCardPieces>[0]
  } | null
  if (!body?.docs?.length) return null
  return toCardPieces(
    body.docs.map((doc) => ({ ...doc, url: doc.url && new URL(doc.url, STAGING).href })),
  )
}
