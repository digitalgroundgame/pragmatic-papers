import type { Metadata } from "next"
import React from "react"

import { Breadcrumbs } from "@/components/Breadcrumbs"
import { Join } from "@/components/Join"
import { PageHeader, PageShell } from "@/components/PageShell"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"

export const metadata: Metadata = {
  title: "Join us — Pragmatic Papers",
  description: "Log in to The Pragmatic Papers, or join the community on Discord.",
  alternates: { canonical: "/join" },
}

/** Where the header's Join Us button leads: log in, or join the Discord. */
export default async function JoinPage(): Promise<React.ReactNode> {
  // Sign-ups open with comments (`ssoOptions.signUp`).
  const [sso, comments] = await Promise.all([isPluginEnabled("sso"), isPluginEnabled("comments")])

  return (
    <>
      <Breadcrumbs shell items={[{ name: "Join us", path: "/join" }]} />
      <PageShell>
        <PageHeader title="Join us" />
        <Join accounts={sso && comments} />
      </PageShell>
    </>
  )
}
