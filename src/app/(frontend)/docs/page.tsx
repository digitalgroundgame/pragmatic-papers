import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { queryPublishedDocs } from "@/plugins/docs/queries"
import { HOME_DOC_SLUG } from "@/plugins/docs/sections"
import type { Metadata } from "next"
import React from "react"

import { DocView, docMetadata } from "./[...path]/DocView"
import { WhatsNew } from "./whats-new/WhatsNew"
import { getSiteName } from "@/data/siteName"
import { pageTitle } from "@/utilities/siteName"

// Prerendered. Saving a doc revalidates it, and a deploy throws away the build's copy once it has
// synced the docs (/next/revalidate-all). The hour is a backstop for what changes without either.
export const revalidate = 3600

export async function generateMetadata(): Promise<Metadata> {
  if (!(await isPluginEnabled("docs"))) return {}
  return (await docMetadata(HOME_DOC_SLUG)) ?? { title: pageTitle("Docs", await getSiteName()) }
}

/** The docs' home: the home doc, or What's new on a site whose docs haven't synced it yet. */
export default async function DocsHomePage(): Promise<React.ReactNode> {
  return <DocView slug={HOME_DOC_SLUG} fallback={<WhatsNew docs={await queryPublishedDocs()} />} />
}
