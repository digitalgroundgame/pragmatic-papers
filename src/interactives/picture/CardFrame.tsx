import React from "react"

import { LogomarkIcon } from "@/components/Logo/icons/LogomarkIcon"

/** The size link previews are drawn at: Open Graph's 1.91:1. */
export const CARD_SIZE = { width: 1200, height: 630 }

/** The colours a link preview card draws in, as hex: `next/og` can't read the theme. */
export const CARD_COLORS = {
  brand: "#ff401a",
  // Brand-colored text on white: the brand's own orange is too light for it (the site's
  // --brand-text). The brand stays in the frame (the top bar, the logo, the eyebrow) and out
  // of the data, where it would read as the site taking a side.
  brandText: "#e0330f",
  ink: "#171717",
  quiet: "#525252",
}

export const CARD_PAD = 56
/** The wordmark is 100×12, so this height draws it 300 wide. */
const LOGO_HEIGHT = 36

interface Props {
  /** The serif line across from the wordmark, already in capitals. */
  eyebrow: string
  title: string
  /** What the card shows below the title, as children of the frame's column. */
  children?: React.ReactNode
}

/**
 * An interactive's link preview frame: the brand bar along the top, the wordmark with the
 * eyebrow across from it, and the title. Drawn with `next/og`, so it is plain flexbox and inline
 * styles.
 */
export function CardFrame({ eyebrow, title, children }: Props): React.ReactElement {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        background: "#ffffff",
        fontFamily: "Geist",
        borderTop: `14px solid ${CARD_COLORS.brand}`,
        padding: `${CARD_PAD - 14}px ${CARD_PAD}px 0`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <LogomarkIcon
          fill={CARD_COLORS.ink}
          brandFill={CARD_COLORS.brand}
          width={(LOGO_HEIGHT * 100) / 12}
          height={LOGO_HEIGHT}
        />
        <div
          style={{
            display: "flex",
            // The site's eyebrow: Libertinus Serif, scaled 112% as the site scales it, in bold
            // (it has no semibold).
            fontFamily: "Libertinus Serif",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 2,
            color: CARD_COLORS.brandText,
          }}
        >
          {eyebrow}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          fontSize: 38,
          fontWeight: 600,
          color: CARD_COLORS.ink,
          marginTop: 26,
          lineHeight: 1.15,
        }}
      >
        {title}
      </div>

      {children}
    </div>
  )
}
