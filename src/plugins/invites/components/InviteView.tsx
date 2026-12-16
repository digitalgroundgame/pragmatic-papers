import { MinimalTemplate } from "@payloadcms/next/templates"
import type { AdminViewServerProps } from "payload"
import React from "react"

import { InvitePage } from "./InvitePage"
import { invitePageProps } from "./invitePageProps"

/**
 * The admin view invite links open. Payload treats it as public (its path isn't exact), so it
 * renders for visitors who aren't signed in, in the login page's minimal frame.
 */
export async function InviteView({
  initPageResult,
  params,
  searchParams,
}: AdminViewServerProps): Promise<React.JSX.Element> {
  const segments = Array.isArray(params?.segments) ? params.segments : []
  const props = await invitePageProps(initPageResult.req, segments, searchParams?.error)
  return (
    <MinimalTemplate>
      <InvitePage {...props} />
    </MinimalTemplate>
  )
}
