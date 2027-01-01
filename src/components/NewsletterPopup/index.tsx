import React from "react"

import { getSiteName } from "@/data/siteName"
import { isPluginEnabled } from "@/globals/Plugins/isPluginEnabled"
import { isExperimentEnabled } from "@/globals/SiteSettings/isExperimentEnabled"
import { getTurnstileSiteKey } from "@/integrations/cloudflare/turnstile"

import { NewsletterPopupTrigger } from "./Trigger"

/**
 * Asks readers who aren't signed in to subscribe, behind the `newsletterPopup` experiment. Pages
 * are one cached copy for everyone, so the browser decides whether and when to ask.
 */
export async function NewsletterPopup(): Promise<React.ReactNode> {
  if (!(await isExperimentEnabled("newsletterPopup"))) return null
  // Sign-ups open with comments (`ssoOptions.signUp`).
  const [sso, comments, siteName] = await Promise.all([
    isPluginEnabled("sso"),
    isPluginEnabled("comments"),
    getSiteName(),
  ])
  return (
    <NewsletterPopupTrigger
      turnstileSiteKey={getTurnstileSiteKey()}
      accounts={sso && comments}
      siteName={siteName}
    />
  )
}
