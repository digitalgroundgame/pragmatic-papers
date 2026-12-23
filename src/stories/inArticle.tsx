import type { Decorator } from "@storybook/nextjs-vite"

import { RICH_TEXT_CLASSES } from "@/components/RichText/classes"
import { cn } from "@/utilities/utils"

/**
 * Renders a block inside an article's rich text, as readers see it: `prose` restyles lists,
 * figures, headings and links inside it, which a story of the bare block never shows.
 */
export const inArticle: Decorator = (Story) => (
  <div className={cn(RICH_TEXT_CLASSES, "prose max-w-none")}>
    <Story />
  </div>
)
