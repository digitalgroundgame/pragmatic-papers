import { JsonLd, scriptSafeJson } from "@/components/JsonLd"
import type { Thing } from "schema-dts"
import { describe, expect, it } from "vitest"

function renderJson(data: Thing | Thing[]): Record<string, unknown> {
  const element = JsonLd({ data })
  const props = element.props as { dangerouslySetInnerHTML: { __html: string } }
  return JSON.parse(props.dangerouslySetInnerHTML.__html) as Record<string, unknown>
}

describe("JsonLd", () => {
  it("wraps multiple entities in a single object with a top-level @context and @graph", () => {
    const data: Thing[] = [
      { "@type": "WebSite", name: "A" },
      { "@type": "Organization", name: "B" },
    ]

    const parsed = renderJson(data)

    expect(parsed["@context"]).toBe("https://schema.org")
    expect(Array.isArray(parsed)).toBe(false)

    const graph = parsed["@graph"] as Record<string, unknown>[]
    expect(graph).toHaveLength(2)
    expect(graph[0]?.["@type"]).toBe("WebSite")
  })

  it("collapses a single-element array to a plain object", () => {
    const parsed = renderJson([{ "@type": "WebSite", name: "A" }])

    expect(parsed["@context"]).toBe("https://schema.org")
    expect(parsed["@type"]).toBe("WebSite")
    expect(parsed["@graph"]).toBeUndefined()
  })

  it("emits a single entity as a plain object", () => {
    const parsed = renderJson({ "@type": "WebSite", name: "A" })

    expect(parsed["@context"]).toBe("https://schema.org")
    expect(parsed["@type"]).toBe("WebSite")
    expect(parsed["@graph"]).toBeUndefined()
  })

  it("emits an empty array as an empty graph", () => {
    const parsed = renderJson([])

    expect(parsed["@context"]).toBe("https://schema.org")
    expect(parsed["@graph"]).toEqual([])
  })

  it("can't be closed early by a title that contains </script>", () => {
    const name = "</script><script>alert(1)</script>"
    const element = JsonLd({ data: { "@type": "Article", name } })
    const html = (element.props as { dangerouslySetInnerHTML: { __html: string } })
      .dangerouslySetInnerHTML.__html

    expect(html).not.toContain("<")
    expect((JSON.parse(html) as { name: string }).name).toBe(name)
  })
})

describe("scriptSafeJson", () => {
  it("escapes every < and reads back unchanged", () => {
    const value = { a: "<!-- x -->", b: ["</SCRIPT>", 1] }
    const json = scriptSafeJson(value)
    expect(json).toBe('{"a":"\\u003c!-- x -->","b":["\\u003c/SCRIPT>",1]}')
    expect(JSON.parse(json)).toEqual(value)
  })
})
