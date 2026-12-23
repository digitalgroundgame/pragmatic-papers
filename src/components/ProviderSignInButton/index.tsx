"use client"

import { cva } from "class-variance-authority"
import React from "react"

import { Button } from "@/components/ui/button"
import { ProviderLogo } from "@/plugins/sso/components/ProviderLogo"
import { cn } from "@/utilities/utils"

/**
 * Each provider's button as its branding guidelines draw it: Google white with a grey outline,
 * or its dark variant; Discord's blurple; Destiny.gg's near-black with its blue on hover;
 * Digital Ground Game's black and white, like its wordmark. The colors are the SSO plugin's
 * tokens (`providerColors.css`), shared with the admin's login page, and switch with the theme
 * themselves. A provider without its own look gets the outline button.
 */
const providerSignInButton = cva("font-medium", {
  variants: {
    provider: {
      google:
        "border-(--sso-google-border) bg-(--sso-google-bg) text-(--sso-google-text) hover:bg-(--sso-google-hover) hover:text-(--sso-google-text)",
      discord:
        "border-(--sso-discord-bg) bg-(--sso-discord-bg) text-(--sso-discord-text) hover:bg-(--sso-discord-hover) hover:text-(--sso-discord-text)",
      destiny:
        "border-(--sso-destiny-border) bg-(--sso-destiny-bg) text-(--sso-destiny-text) hover:border-(--sso-destiny-hover-border) hover:bg-(--sso-destiny-hover) hover:text-(--sso-destiny-text)",
      digitalgroundgame:
        "border-(--sso-digitalgroundgame-bg) bg-(--sso-digitalgroundgame-bg) text-(--sso-digitalgroundgame-text) hover:bg-(--sso-digitalgroundgame-hover) hover:text-(--sso-digitalgroundgame-text)",
      other: "",
    },
    shape: {
      /** The logo alone, in a square. */
      icon: "size-10",
      label: "h-10 justify-start gap-3 px-4",
    },
  },
  defaultVariants: { provider: "other", shape: "label" },
})

type Brand = "google" | "discord" | "destiny" | "digitalgroundgame"

const BRANDS: readonly string[] = [
  "google",
  "discord",
  "destiny",
  "digitalgroundgame",
] satisfies Brand[]

const isBrand = (id: string): id is Brand => BRANDS.includes(id)

export interface ProviderSignInButtonProps {
  /** The provider's id: `google`, `discord`, `destiny` or `digitalgroundgame` get their own look. */
  provider: string
  label: string
  onClick: () => void
  disabled?: boolean
  /** Just the logo, in a square: for a row of them beside a line of text. */
  iconOnly?: boolean
  className?: string
}

/** "Sign in with Google", in the provider's own colors and with its logo. */
export const ProviderSignInButton: React.FC<ProviderSignInButtonProps> = ({
  provider,
  label,
  onClick,
  disabled,
  iconOnly = false,
  className,
}) => {
  const logo = isBrand(provider) ? (
    <span className="inline-flex size-5 shrink-0 [&_svg]:size-full">
      <ProviderLogo provider={provider} />
    </span>
  ) : null
  return (
    <Button
      type="button"
      // A branded button brings all of its own colors; the outline variant's include
      // `dark:` ones that would win over them.
      variant={isBrand(provider) ? "default" : "outline"}
      size={iconOnly && logo ? "icon-lg" : "lg"}
      disabled={disabled}
      onClick={onClick}
      data-provider={provider}
      title={iconOnly && logo ? `Sign in with ${label}` : undefined}
      className={cn(
        providerSignInButton({
          provider: isBrand(provider) ? provider : "other",
          shape: iconOnly && logo ? "icon" : "label",
        }),
        className,
      )}
    >
      {logo}
      {iconOnly && logo ? (
        <span className="sr-only">Sign in with {label}</span>
      ) : (
        <>Sign in with {label}</>
      )}
    </Button>
  )
}
