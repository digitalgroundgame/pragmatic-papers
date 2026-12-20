import { ContentBlock } from "@/blocks/Content/Component"
import { Logo } from "@/components/Logo"
import { Menu } from "@/components/Menu"
import { SocialLinks } from "@/components/SocialLinks"
import type { Footer } from "@/payload-types"
import { getGlobal } from "@/data/globals"
import { Copyright } from "./Copyright"
import { LazyModeToggle } from "@/components/ModeToggleAnalytics.lazy"
import { PrefetchLink } from "@/components/Link/PrefetchLink"

/** The AGPL asks a site running this code to offer its users the source. */
export const SOURCE_CODE_URL = "https://github.com/digitalgroundgame/pragmatic-papers"

export async function Footer(): Promise<React.ReactElement> {
  const { id, navItems, socials, copyright, layout }: Footer = await getGlobal("footer", 2)

  return (
    <footer className="container space-y-2 py-2">
      {layout && (
        <div className="border-t pt-6">
          {/* The footer is already a padded container, so its blocks don't pad again. */}
          {layout.map((block, index) => (
            <ContentBlock key={block.id || index} {...block} className="px-0" />
          ))}
        </div>
      )}
      <div className="flex flex-col justify-between gap-2 border-t pt-4 md:flex-row md:items-center">
        <PrefetchLink href="/" className="flex-1">
          <Logo size="sm" />
        </PrefetchLink>
        <div className="flex flex-row items-center gap-2">
          <SocialLinks parentId={id} socials={socials} aria-label="Footer Social Links" />
          <LazyModeToggle location="footer" />
        </div>
      </div>
      <div className="flex flex-col-reverse items-start gap-1 md:flex-row md:items-center md:justify-between md:gap-2">
        <div className="flex flex-row flex-wrap items-center gap-x-3 gap-y-1">
          <Copyright copyright={copyright} />
          <a
            href={SOURCE_CODE_URL}
            className="text-sm underline-offset-4 hover:underline"
            rel="noopener noreferrer"
          >
            Source code
          </a>
        </div>
        <Menu menu={navItems} label="Footer" />
      </div>
    </footer>
  )
}
