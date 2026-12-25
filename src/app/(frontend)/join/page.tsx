import type { Metadata } from "next"
import React from "react"

import { Join } from "@/components/Join"
import { getGlobal } from "@/data/globals"
import { queryPolicyPages } from "@/data/queries"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"

export const metadata: Metadata = {
  title: "Join us — Pragmatic Papers",
  description: "Sign in to The Pragmatic Papers, or join the community on Discord.",
  alternates: { canonical: "/join" },
}

/** Where the header's Join Us button leads: sign in, or join the Discord. */
export default async function JoinPage(): Promise<React.ReactNode> {
  // Sign-ups open with comments (`ssoOptions.signUp`).
  const [sso, comments, { copyright }, policies] = await Promise.all([
    isPluginEnabled("sso"),
    isPluginEnabled("comments"),
    getGlobal("footer", 2),
    queryPolicyPages(),
  ])

  return <Join accounts={sso && comments} copyright={copyright} policies={policies} />
}
