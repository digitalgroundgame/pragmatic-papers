import React from "react"

import { CMSButton } from "@/components/Button"
import { Media } from "@/components/Media"
import { isMedia } from "@/components/Media/types"
import RichText from "@/components/RichText"
import { hasH1 } from "@/heros/RenderHero"
import type { Page } from "@/payload-types"

import { PageHeader } from "."

/** The hero types whose Hero tab offers media. */
const MEDIA_HEROES = new Set<Page["hero"]["type"]>(["highImpact", "mediumImpact"])

/**
 * A site page's header, in the shell's header frame: the page's hero text when it has some,
 * else its title (and the route's own line under it, for a page that isn't there yet), then the
 * hero's links as buttons and its media under them, at the shell's width. Every hero type draws
 * the same way here: a listing page opens on its heading like the rest of the shell, so a High
 * impact hero's picture sits under the text rather than behind it.
 */
export function SitePageHeader({
  hero,
  title,
  description,
}: {
  hero?: Page["hero"] | null
  title: string
  /** The line under the title while the route has no page to read. */
  description?: string
}): React.ReactNode {
  if (!hero) return <PageHeader title={title} description={description} />
  if (hero.type === "none") return <PageHeader title={title} />

  const links = (hero.links ?? []).flatMap(({ id, link }) => (link ? [{ id, link }] : []))
  const media = MEDIA_HEROES.has(hero.type) && isMedia(hero.media) ? hero.media : null

  const buttons = links.length > 0 && (
    <ul className="flex flex-wrap gap-4 pt-3 group-data-[align=center]/page:justify-center">
      {links.map(({ id, link }, i) => (
        <li key={id ?? i}>
          <CMSButton link={link} variant={link.variant ?? "default"} />
        </li>
      ))}
    </ul>
  )

  return (
    <>
      {hero.richText ? (
        <header className="[&_p]:text-muted-foreground max-w-2xl space-y-3 group-data-[align=center]/page:mx-auto">
          {!hasH1(hero.richText) && <h1 className="sr-only">{title}</h1>}
          <RichText data={hero.richText} enableGutter={false} enableProse={false} />
          {buttons}
        </header>
      ) : (
        <PageHeader title={title}>{buttons}</PageHeader>
      )}
      {media && (
        <figure className="space-y-3">
          <Media media={media} sizes="(max-width: 1280px) 100vw, 1248px" variant="large" preload />
          {media.caption && (
            <figcaption className="text-muted-foreground text-sm">
              <RichText data={media.caption} enableGutter={false} enableProse={false} />
            </figcaption>
          )}
        </figure>
      )}
    </>
  )
}
