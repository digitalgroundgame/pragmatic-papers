import type { Graph, Thing, WithContext } from "schema-dts"
import React from "react"

/**
 * JSON for an inline `<script>`. Titles and names come from editors, and the HTML parser ends
 * a script at the first `</script`, whatever JSON quoting surrounds it, so every `<` is written
 * as its `\u003c` escape, which JSON parsers read back as `<`.
 */
export function scriptSafeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c")
}

interface JsonLdProps {
  data: Thing | Thing[]
}

export function JsonLd({ data }: JsonLdProps): React.ReactElement {
  const nodes = Array.isArray(data) ? data : [data]
  const json: WithContext<Thing> | Graph =
    nodes.length === 1
      ? ({ "@context": "https://schema.org", ...(nodes[0] as object) } as WithContext<Thing>)
      : { "@context": "https://schema.org", "@graph": nodes }

  return (
    // eslint-disable-next-line react/no-danger -- JSON, with "<" escaped so it can't close the tag
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: scriptSafeJson(json) }} />
  )
}
