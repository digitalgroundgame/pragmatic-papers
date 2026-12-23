import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { PINNED_HEADER_CLASS } from "@/components/PageTransition"
import { cn } from "@/utilities/utils"
import { MegaMenu } from "@/components/MegaMenu"
import { Menu } from "@/components/Menu"
import { SocialLinks } from "@/components/SocialLinks"
import { Ticker } from "@/components/Ticker"
import { HeaderLogo } from "@/Header/chrome"
import { HeaderActions } from "@/Header/HeaderActions/Component"
import { LazyMobileMenu } from "@/Header/MobileMenu/Component.lazy"
import { MinimalHeader } from "@/Header/MinimalHeader"
import { LazySettingsSheet } from "@/Header/SettingsSheet/Component.lazy"
import { ThinHeader } from "@/Header/ThinHeader"
import { HeaderTemplateSwitch } from "@/Header/templates"
import type { Footer, Header } from "@/payload-types"
import { getGlobal } from "@/data/globals"
import React from "react"
import { PrefetchLink } from "@/components/Link/PrefetchLink"

/**
 * The default template. Its menus, sheets and mode toggles render as their buttons and links,
 * and load their interactive parts when the reader first reaches for them (`LoadOnInteraction`),
 * so none of base-ui's dialogs and menus is in the JavaScript a page loads first.
 */
export async function DefaultHeader(): Promise<React.JSX.Element> {
  const [{ navItems, actions }, { socials }]: [Header, Footer] = await Promise.all([
    getGlobal("header", 1),
    getGlobal("footer", 2),
  ])

  return (
    <>
      <header className={cn("bg-background sticky top-0 z-50", PINNED_HEADER_CLASS)}>
        <div className="container">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 border-b py-3">
            <div className="flex items-center gap-1">
              <LazyMobileMenu
                menu={<Menu menu={navItems} label="Main" layout="stacked" />}
                socials={<SocialLinks socials={socials} />}
              />
            </div>
            <PrefetchLink
              href="/"
              aria-label="Link to Home"
              className="inline-flex items-center justify-center"
            >
              <HeaderLogo />
            </PrefetchLink>
            <div className="flex items-center justify-end gap-2">
              <div className="hidden lg:flex">
                <LazyModeToggle location="header" showFresh />
              </div>
              <HeaderActions actions={actions} className="hidden lg:flex" />
              <LazySettingsSheet
                actions={
                  <HeaderActions actions={actions} className="w-full [&>a]:min-w-0 [&>a]:flex-1" />
                }
              />
            </div>
          </div>
        </div>
      </header>
      <MegaMenu menu={navItems} label="Main" />
      {/* Outside the sticky header: it sticks below it on its own while it scrolls, and scrolls
          away with the page once paused. */}
      <Ticker />
    </>
  )
}

/**
 * The site's header, in the template the current route wears (`HEADER_TEMPLATES`): the default
 * everywhere, another where a route asks for it.
 */
export function Header(): React.JSX.Element {
  return (
    <HeaderTemplateSwitch
      templates={{ default: <DefaultHeader />, minimal: <MinimalHeader />, thin: <ThinHeader /> }}
    />
  )
}
