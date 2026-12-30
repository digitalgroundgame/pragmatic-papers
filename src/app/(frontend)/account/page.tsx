import { notFound } from "next/navigation"
import type { Metadata } from "next"
import React from "react"

import { Account } from "@/components/Account"
import { getCardPieces } from "@/components/Account/getCardPieces"
import { PageShell } from "@/components/PageShell"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"

export const metadata: Metadata = {
  title: "Your account — Pragmatic Papers",
  robots: { index: false },
}

/**
 * The signed-in reader's account. The page is the same for everyone, so it caches like any
 * other; `Account` reads who is signed in from `/api/account` once it loads.
 */
export default async function AccountPage(): Promise<React.ReactNode> {
  if (!(await isPluginEnabled("sso"))) notFound()

  return (
    <PageShell className="pt-8">
      <div className="mx-auto max-w-2xl space-y-10">
        <Account
          pieces={await getCardPieces()}
          designer={await isExperimentEnabled("cardDesigner")}
        />
      </div>
    </PageShell>
  )
}
