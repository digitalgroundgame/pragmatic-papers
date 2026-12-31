import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { queryPublishedDocs } from "@/plugins/docs/queries"
import { WHATS_NEW_PATH } from "@/plugins/docs/sections"
import { getSiteURL } from "@/utilities/getURL"
import { mergeOpenGraph } from "@/utilities/mergeOpenGraph"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import React from "react"

import { WhatsNew } from "./WhatsNew"
import { getSiteName } from "@/data/siteName"
import { pageTitle } from "@/utilities/siteName"

// Prerendered. Saving a doc revalidates it, and a deploy throws away the build's copy once it has
// synced the docs (/next/revalidate-all). The hour is a backstop for what changes without either.
export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  if (!(await isPluginEnabled("docs"))) return {}
  const canonicalUrl = `${getSiteURL()}${WHATS_NEW_PATH}`
  const siteName = await getSiteName()
  const title = pageTitle("What's new in the docs", siteName)
  const description = `Every ${siteName} help doc, newest first.`
  return {
    title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: mergeOpenGraph(siteName, { title, description, url: canonicalUrl }),
  }
}

export default async function WhatsNewPage(): Promise<React.ReactNode> {
  if (!(await isPluginEnabled("docs"))) notFound()
  return <WhatsNew docs={await queryPublishedDocs()} />
}
