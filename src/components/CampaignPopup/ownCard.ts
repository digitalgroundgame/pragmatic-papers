import { readyToDraw } from "@/components/Account/cardEntrance"
import { readOwn } from "@/components/Account/useOwn"
import type { CardPieces } from "@/components/Account/cardPieces"
import type { MyCard } from "@/endpoints/readerCard"
import type { MyAchievements, MyReading } from "@/plugins/achievements"
import type { AccountSummary } from "@/plugins/sso/endpoints/account"

/** What a card says about its reader. */
export interface OwnCard {
  account: AccountSummary
  reading: MyReading | null
  achievements: MyAchievements | null
  /** What they can use, to draw the sample with. */
  pieces?: CardPieces
}

/**
 * The signed-in reader's card, for a campaign that asks them to design it: `designed` once they
 * have, and null when it can't be shown.
 */
export async function getOwnCard(apiPath = "/api"): Promise<OwnCard | "designed" | null> {
  const [account, card, reading, achievements] = await Promise.all([
    readOwn<AccountSummary>(`${apiPath}/account`),
    readOwn<MyCard>(`${apiPath}/card/mine`),
    readOwn<MyReading>(`${apiPath}/reading/mine`),
    readOwn<MyAchievements>(`${apiPath}/achievements/mine`),
  ])
  if (!account || !card) return null
  if (card.design) return "designed"
  const pieces = (await readOwn<CardPieces>(`${apiPath}/card/pieces`)) ?? undefined
  // The card swaps its initials for the picture once that loads, which would show mid-air.
  if (account.image) await readyToDraw([account.image])
  return { account, reading, achievements, pieces }
}
