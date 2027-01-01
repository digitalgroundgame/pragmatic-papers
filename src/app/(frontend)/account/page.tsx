import { notFound } from "next/navigation"
import type { Metadata } from "next"
import React from "react"

import { Account } from "@/components/Account"
import { getCardPieces } from "@/components/Account/getCardPieces"
import { PageShell } from "@/components/PageShell"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { getSiteName } from "@/data/siteName"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import { pageTitle } from "@/utilities/siteName"

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: pageTitle("Your account", await getSiteName()),
    robots: { index: false },
  }
}

/**
 * The signed-in reader's account. The page is the same for everyone, so it caches like any
 * other; `Account` reads who is signed in from `/api/account` once it loads.
 */
export default async function AccountPage(): Promise<React.ReactNode> {
  if (!(await isPluginEnabled("sso"))) notFound()
  const cards = await isExperimentEnabled("cardDesigner")

  return (
    <PageShell className="pt-8">
      <div className="mx-auto max-w-2xl space-y-10">
        <Account pieces={cards ? await getCardPieces() : undefined} cards={cards} />
      </div>
    </PageShell>
  )
}
