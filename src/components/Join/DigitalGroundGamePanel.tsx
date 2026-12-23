import React from "react"

import {
  DigitalGroundGameLogo,
  DigitalGroundGamePattern,
} from "@/components/Logo/DigitalGroundGameLogo"
import { LinkButton } from "@/components/ui/link-button"
import { ProviderLogo } from "@/plugins/sso/components/ProviderLogo"

import { DISCORD_INVITE_URL } from "./discord"

/**
 * The other half of the Join page: Digital Ground Game, in its own blue (#1144ff) with its
 * wordmark and slogan. Its server is where people join, so Discord is only the button's icon.
 */
export const DigitalGroundGamePanel: React.FC<{
  /** `h1` where the panel is all the page has. */
  heading: "h1" | "h2"
}> = ({ heading: Heading }) => (
  <section
    aria-labelledby="join-community"
    className="relative grid min-h-80 place-items-center overflow-hidden bg-[oklch(0.509_0.275_264.6)] px-6 py-12 text-center text-white"
  >
    {/* Faded out behind the text, to keep it readable. */}
    <DigitalGroundGamePattern
      id="join-community-pattern"
      className="pointer-events-none absolute inset-0 h-full w-full mask-[radial-gradient(closest-side,transparent_60%,black)] opacity-10"
    />
    <div className="relative flex max-w-sm flex-col items-center gap-6">
      <DigitalGroundGameLogo className="w-56 lg:w-72" />
      <div className="space-y-2">
        <Heading id="join-community" className="text-3xl lg:text-4xl">
          Defending democracy, one action at a time
        </Heading>
        <p className="text-balance">Join the volunteer community behind The Pragmatic Papers.</p>
      </div>
      <LinkButton
        size="lg"
        className="h-10 gap-2 bg-white px-6 text-black [a]:hover:bg-white/90"
        href={DISCORD_INVITE_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        <span className="inline-flex size-5 items-center text-(--sso-discord-bg) [&_svg]:size-full!">
          <ProviderLogo provider="discord" />
        </span>
        Join our Discord
      </LinkButton>
    </div>
  </section>
)
