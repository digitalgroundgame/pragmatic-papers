import type { BlockJSX } from "payload"

import type { FootnoteBlock } from "@/payload-types"

/**
 * `<footnote note="…" url="https://…"/>` inside a sentence, `url` optional. A footnote that
 * links to a document on the site can't be written: its link is an id, which differs per site.
 */
export const footnoteJSX: BlockJSX = {
  export: ({ fields }) => {
    const { note, attributionEnabled, link } = fields as unknown as FootnoteBlock
    if (!attributionEnabled || !link) return { props: { note } }
    if (link.type !== "custom" || !link.url) {
      throw new Error(`A footnote linking to a page on the site can't be written as Markdown`)
    }
    return { props: { note, url: link.url } }
  },
  import: ({ props }) => {
    const note = typeof props.note === "string" ? props.note : ""
    const url = typeof props.url === "string" && props.url ? props.url : undefined
    return {
      note,
      attributionEnabled: Boolean(url),
      ...(url && { link: { type: "custom", url, newTab: true } }),
    }
  },
}
