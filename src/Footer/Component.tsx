import { ContentBlock } from "@/blocks/Content/Component"
import { Logo } from "@/components/Logo"
import { Menu } from "@/components/Menu"
import { SocialLinks } from "@/components/SocialLinks"
import type { Footer } from "@/payload-types"
import { getGlobal } from "@/data/globals"
import { Copyright } from "./Copyright"
import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { SnowPile } from "@/components/Snowfall/SnowPile"
import { SnowToggle } from "@/components/Snowfall/SnowToggle"
import { PrefetchLink } from "@/components/Link/PrefetchLink"

export async function Footer(): Promise<React.ReactElement> {
  const { id, navItems, socials, copyright, layout }: Footer = await getGlobal("footer", 2)

  return (
    <footer>
      {layout && (
        <div className="container pt-2">
          <div className="border-t pt-6">
            {/* The footer is already a padded container, so its blocks don't pad again. */}
            {layout.map((block, index) => (
              <ContentBlock key={block.id || index} {...block} className="px-0" />
            ))}
          </div>
        </div>
      )}
      {/* In front of the holiday snow while its pile lies here, so the flakes land. */}
      <div className="relative py-2 has-data-[slot=snow-pile]:z-50">
        <SnowPile />
        <div className="container space-y-2">
          <div className="flex flex-col justify-between gap-2 border-t pt-4 md:flex-row md:items-center">
            <PrefetchLink href="/" className="flex-1">
              <Logo size="sm" />
            </PrefetchLink>
            <div className="flex flex-row items-center gap-2">
              <SocialLinks parentId={id} socials={socials} aria-label="Footer Social Links" />
              <LazyModeToggle location="footer" />
              <SnowToggle />
            </div>
          </div>
          <div className="flex flex-col-reverse items-start gap-1 md:flex-row md:items-center md:justify-between md:gap-2">
            <Copyright copyright={copyright} />
            <Menu menu={navItems} label="Footer" />
          </div>
        </div>
      </div>
    </footer>
  )
}
