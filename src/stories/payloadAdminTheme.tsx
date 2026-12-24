// Payload's component styles (Table, Pill, Button…), as the admin loads them. They sit in the
// `payload-default` layer and are scoped to Payload's class names.
import "@payloadcms/ui/styles.css"
import type { Decorator } from "@storybook/nextjs-vite"

/**
 * Payload's admin theme variables (light theme, from @payloadcms/ui's styles) and its spacing
 * unit, for stories of admin-panel components rendered outside the admin. Without them the
 * `var(--theme-*)` colors resolve to nothing, axe checks the wrong contrast, and Payload's
 * elements lose their padding.
 */
const lightTheme = {
  // Payload's spacing unit and radii (scss/app.scss), which its elements' padding reads.
  "--base-px": "20",
  "--base-body-size": "13",
  "--base": "calc((20 / 13) * 1rem)",
  "--style-radius-s": "3px",
  "--style-radius-m": "4px",
  "--style-radius-l": "8px",
  "--font-body":
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  "--theme-bg": "rgb(255, 255, 255)",
  "--theme-elevation-0": "rgb(255, 255, 255)",
  "--theme-elevation-150": "rgb(221, 221, 221)",
  "--theme-elevation-250": "rgb(195, 195, 195)",
  "--theme-elevation-450": "rgb(141, 141, 141)",
  "--theme-elevation-500": "rgb(128, 128, 128)",
  "--theme-elevation-600": "rgb(101, 101, 101)",
  "--theme-elevation-700": "rgb(74, 74, 74)",
  "--theme-elevation-750": "rgb(60, 60, 60)",
  "--theme-elevation-850": "rgb(34, 34, 34)",
  "--theme-success-800": "rgb(18, 66, 90)",
  "--theme-warning-150": "rgb(243, 212, 186)",
  "--theme-warning-800": "rgb(90, 55, 19)",
  "--theme-error-150": "rgb(247, 208, 204)",
  "--theme-error-800": "rgb(105, 39, 37)",
  "--theme-text": "rgb(47, 47, 47)",
  "--theme-elevation-50": "rgb(245, 245, 245)",
  "--theme-elevation-100": "rgb(235, 235, 235)",
  "--theme-elevation-200": "rgb(208, 208, 208)",
  "--theme-elevation-300": "rgb(181, 181, 181)",
  "--theme-elevation-400": "rgb(154, 154, 154)",
  "--theme-elevation-650": "rgb(87, 87, 87)",
  "--theme-elevation-800": "rgb(47, 47, 47)",
  "--theme-success-100": "rgb(218, 237, 248)",
  "--theme-success-150": "rgb(188, 225, 248)",
  "--theme-success-500": "rgb(21, 135, 186)",
  "--theme-success-900": "rgb(19, 44, 58)",
  "--theme-warning-100": "rgb(248, 232, 219)",
  "--theme-warning-500": "rgb(185, 108, 13)",
  "--theme-warning-900": "rgb(56, 38, 20)",
} as React.CSSProperties

export const withPayloadAdminTheme: Decorator = (Story) => (
  <div
    style={{
      ...lightTheme,
      background: "var(--theme-bg)",
      color: "var(--theme-text)",
      fontFamily: "system-ui, sans-serif",
      padding: "1rem",
    }}
  >
    <Story />
  </div>
)

/**
 * Puts the same theme on <html>, for a component that renders in a portal on <body>, outside the
 * decorator. Returns its undo, so a story's `beforeEach` can return it.
 */
export const applyPayloadAdminTheme = (): (() => void) => {
  const { style } = document.documentElement
  const names = Object.keys(lightTheme)
  for (const [name, value] of Object.entries(lightTheme)) style.setProperty(name, String(value))
  return () => names.forEach((name) => style.removeProperty(name))
}
