import type { Metadata } from "next"
import React from "react"

import { Join } from "@/components/Join"
import { getGlobal } from "@/data/globals"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { getSiteName } from "@/data/siteName"
import { pageTitle } from "@/utilities/siteName"

export async function generateMetadata(): Promise<Metadata> {
  const siteName = await getSiteName()
  return {
    title: pageTitle("Join us", siteName),
    description: `Sign in to ${siteName}, or join the community on Discord.`,
    alternates: { canonical: "/join" },
  }
}

/** Where the header's Join Us button leads: sign in, or join the Discord. */
export default async function JoinPage(): Promise<React.ReactNode> {
  // Sign-ups open with comments (`ssoOptions.signUp`).
  const [sso, comments, footer, siteName] = await Promise.all([
    isPluginEnabled("sso"),
    isPluginEnabled("comments"),
    getGlobal("footer", 2),
    getSiteName(),
  ])

  return <Join accounts={sso && comments} footer={footer} siteName={siteName} />
}
