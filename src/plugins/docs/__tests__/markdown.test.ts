import { readFileSync } from "node:fs"
import path from "node:path"

import configPromise from "@payload-config"
import { format as prettier, resolveConfig } from "prettier"
import { describe, expect, it } from "vitest"

import { formatDocFile, parseDocFile } from "../docFile"
import { contentToMarkdown, docsEditorConfig, markdownToContent } from "../markdown"
import { DOCS_DIR, listDocFiles } from "../repoDocFiles"

const editorConfig = docsEditorConfig(await configPromise)
const docs = await listDocFiles()

const paragraph = (text: string, format = 0) => ({
  type: "paragraph",
  children: [{ type: "text", text, format }],
})

const paragraphOf = (...children: object[]) => ({
  type: "paragraph",
  version: 1,
  format: "",
  indent: 0,
  direction: null,
  children,
})

describe("markdownToContent", () => {
  it("turns a picture on its own line into a Media block that names its file", () => {
    const { root } = markdownToContent(
      "photos",
      "Before.\n\n![A drawer](photos-a.png)\n\nAfter.",
      editorConfig,
    )
    expect(root.children.map((node) => node.type)).toEqual(["paragraph", "block", "paragraph"])
    expect(root.children[1]).toMatchObject({
      type: "block",
      fields: { blockType: "mediaBlock", media: { $media: "photos-a.png", alt: "A drawer" } },
    })
  })

  it("gives the same picture the same block id every time", () => {
    const once = markdownToContent("photos", "![A](photos-a.png)", editorConfig)
    expect(markdownToContent("photos", "![A](photos-a.png)", editorConfig)).toEqual(once)
  })

  it("reads inline code", () => {
    const { root } = markdownToContent("photos", "Type `/banner`.", editorConfig)
    expect(root.children[0]).toMatchObject({
      children: [{ text: "Type " }, { text: "/banner", format: 16 }, { text: "." }],
    })
  })
})

describe("contentToMarkdown", () => {
  it("writes Media blocks as pictures", () => {
    const content = {
      root: {
        type: "root",
        children: [
          paragraph("Hello"),
          {
            type: "block",
            fields: { blockType: "mediaBlock", media: { $media: "photos-a.png", alt: "A" } },
          },
          paragraph("Bold", 1),
        ],
      },
    }
    expect(contentToMarkdown(content, editorConfig)).toBe("Hello\n\n![A](photos-a.png)\n\n**Bold**")
  })

  it("refuses a block Markdown can't hold", () => {
    const content = {
      root: {
        type: "root",
        children: [{ type: "block", fields: { blockType: "mediaCollage" } }],
      },
    }
    expect(() => contentToMarkdown(content, editorConfig)).toThrow(/mediaCollage block/)
  })
})

// A doc shows the blocks it describes, written as tags Payload's Markdown import reads.
describe("block tags", () => {
  const roundTrip = (markdown: string) =>
    contentToMarkdown(markdownToContent("tags", markdown, editorConfig), editorConfig)
  const fieldsOf = (markdown: string) =>
    markdownToContent("tags", markdown, editorConfig).root.children.map((node) => node.fields)

  it("reads a banner with Markdown inside", () => {
    const markdown = '<banner style="warning">\n**Note:** read this.\n</banner>'
    expect(fieldsOf(markdown)[0]).toMatchObject({
      blockType: "banner",
      style: "warning",
      content: {
        root: { children: [{ children: [{ text: "Note:", format: 1 }, { text: " read this." }] }] },
      },
    })
    expect(roundTrip(markdown)).toBe(markdown)
  })

  it("falls back to an info banner for a style it doesn't know", () => {
    expect(fieldsOf('<banner style="loud">\nHi.\n</banner>')[0]).toMatchObject({ style: "info" })
  })

  it("reads a fenced code block", () => {
    const markdown = "```css\na {\n  color: red;\n}\n```"
    expect(fieldsOf(markdown)[0]).toMatchObject({
      blockType: "code",
      language: "css",
      code: "a {\n  color: red;\n}",
    })
    expect(roundTrip(markdown)).toBe(markdown)
  })

  it("reads display math with its description", () => {
    const markdown = '<displayMathBlock description="one half">\n\\frac{1}{2}\n</displayMathBlock>'
    expect(fieldsOf(markdown)[0]).toMatchObject({
      blockType: "displayMathBlock",
      math: "\\frac{1}{2}",
      description: "one half",
    })
    expect(roundTrip(markdown)).toBe(markdown)
  })

  it("reads inline math and footnotes inside a sentence", () => {
    const markdown =
      'So <inlineMathBlock description="x squared">x^2</inlineMathBlock> grows<footnote note="Fast." url="https://example.com"/> and shrinks<footnote note="Slowly."/>.'
    const [sentence] = markdownToContent("tags", markdown, editorConfig).root.children
    expect(sentence?.children).toMatchObject([
      { text: "So " },
      { type: "inlineBlock", fields: { blockType: "inlineMathBlock", math: "x^2" } },
      { text: " grows" },
      {
        type: "inlineBlock",
        fields: {
          blockType: "footnote",
          note: "Fast.",
          attributionEnabled: true,
          link: { type: "custom", url: "https://example.com" },
        },
      },
      { text: " and shrinks" },
      {
        type: "inlineBlock",
        fields: { blockType: "footnote", note: "Slowly.", attributionEnabled: false },
      },
      { text: "." },
    ])
    expect(roundTrip(markdown)).toBe(markdown)
  })

  it("refuses a footnote linking to a page on the site", () => {
    const content = {
      root: {
        type: "root",
        children: [
          paragraphOf({
            type: "inlineBlock",
            version: 1,
            fields: {
              blockType: "footnote",
              note: "See the volume.",
              attributionEnabled: true,
              link: { type: "reference", reference: { relationTo: "volumes", value: 3 } },
            },
          }),
        ],
      },
    }
    expect(() => contentToMarkdown(content, editorConfig)).toThrow(/page on the site/)
  })

  it.each([
    ["an avatar", { avatar: 7 }],
    ["a citation", { enableCitation: true, citation: { type: "custom", url: "https://a.b" } }],
    ["a description of several lines", { description: "One.\nTwo." }],
  ])("refuses a timeline event with %s", (_, extra) => {
    const content = {
      root: {
        type: "root",
        children: [
          {
            type: "block",
            version: 2,
            format: "",
            fields: {
              blockType: "timeline",
              events: [{ date: "2025-01-09T12:00:00.000Z", title: "Introduced", ...extra }],
            },
          },
        ],
      },
    }
    expect(() => contentToMarkdown(content, editorConfig)).toThrow(/timeline event/)
  })

  it("reads a timeline, one dated event per line", () => {
    const markdown = [
      '<timeline title="A bill">',
      "- 2025-01-09 **Introduced**: Sent to committee.",
      "- 2025-04-02 **Passed**",
      "- 2025-05-21",
      "</timeline>",
    ].join("\n")
    expect(fieldsOf(markdown)[0]).toMatchObject({
      blockType: "timeline",
      title: "A bill",
      events: [
        {
          date: "2025-01-09T12:00:00.000Z",
          title: "Introduced",
          description: "Sent to committee.",
        },
        { date: "2025-04-02T12:00:00.000Z", title: "Passed" },
        { date: "2025-05-21T12:00:00.000Z" },
      ],
    })
    expect(roundTrip(markdown)).toBe(markdown)
  })
})

// What the export writes (formatted by Prettier, as the commit hook would) is what the sync
// reads, so a doc that comes back different here would change the next time it's exported.
describe.each(docs.map((doc) => [path.relative(DOCS_DIR, doc.file), doc] as const))(
  "src/docs/%s",
  (name, { slug, file }) => {
    it("comes back the same through the editor", async () => {
      const source = readFileSync(file, "utf8")
      const { meta, body } = parseDocFile(source, name)
      const content = markdownToContent(slug, body, editorConfig)
      const again = formatDocFile({ meta, body: contentToMarkdown(content, editorConfig) })
      const options = await resolveConfig(file)
      expect(await prettier(again, { ...options, parser: "markdown" })).toBe(source)
    })
  },
)
