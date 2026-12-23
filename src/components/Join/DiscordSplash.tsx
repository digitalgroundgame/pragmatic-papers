import React from "react"

import { PaperIconPattern } from "@/components/Logo/icons/PaperIconPattern"
import { LinkButton } from "@/components/ui/link-button"
import { ProviderLogo } from "@/plugins/sso/components/ProviderLogo"

import { DISCORD_INVITE_URL } from "./discord"

/** The Discord half of the Join page: a panel in Discord's blurple with the invite. */
export const DiscordSplash: React.FC<{
  /** `h1` where the panel is all the page has. */
  heading: "h1" | "h2"
}> = ({ heading: Heading }) => (
  <section
    aria-labelledby="join-discord"
    className="relative grid min-h-80 place-items-center overflow-hidden rounded-sm bg-(--sso-discord-bg) px-6 py-12 text-center text-(--sso-discord-text)"
  >
    {/* Faded out behind the text, whose contrast on the blurple has none to spare. */}
    <PaperIconPattern
      id="join-discord-pattern"
      className="absolute inset-0 h-full w-full mask-[radial-gradient(closest-side,transparent_60%,black)] opacity-10"
    />
    <div className="relative flex max-w-sm flex-col items-center gap-6">
      <span className="w-20 lg:w-28 [&_svg]:w-full">
        <ProviderLogo provider="discord" />
      </span>
      <div className="space-y-2">
        <Heading id="join-discord" className="text-4xl lg:text-5xl">
          Join the Discord
        </Heading>
        <p>Talk with other readers and the people who write the papers.</p>
      </div>
      <LinkButton
        size="lg"
        className="h-10 bg-white px-6 text-(--sso-discord-bg) [a]:hover:bg-white/90"
        href={DISCORD_INVITE_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Join our Discord
      </LinkButton>
    </div>
  </section>
)
