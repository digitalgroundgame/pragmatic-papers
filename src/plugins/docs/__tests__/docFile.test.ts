import { describe, expect, it } from "vitest"

import {
  formatDocFile,
  formatImageLine,
  imagesIn,
  parseDocFile,
  parseFocus,
  parseImageLine,
} from "../docFile"

const source = `---
title: Find a photo: on Unsplash
navTitle: Unsplash photos
summary: "Search Unsplash. # Not a comment"
publishedAt: 2026-10-18
revisedAt: 2026-10-20
heroImage: unsplash-photos-hero.webp
heroAlt: The search
audience: [writer, editor]
showTableOfContents: false
---

Some **text**.

![A drawer \\] with a bracket](unsplash-photos-drawer.webp)
`

describe("parseDocFile", () => {
  it("reads the front matter and the body", () => {
    expect(parseDocFile(source, "a.md")).toEqual({
      meta: {
        title: "Find a photo: on Unsplash",
        navTitle: "Unsplash photos",
        summary: "Search Unsplash. # Not a comment",
        publishedAt: "2026-10-18",
        revisedAt: "2026-10-20",
        heroImage: "unsplash-photos-hero.webp",
        heroAlt: "The search",
        audience: ["writer", "editor"],
        showTableOfContents: false,
      },
      body: "Some **text**.\n\n![A drawer \\] with a bracket](unsplash-photos-drawer.webp)",
    })
  })

  it("writes it back the same, quoting only what needs it", () => {
    const formatted = formatDocFile(parseDocFile(source, "a.md"))
    expect(formatted).toContain('title: "Find a photo: on Unsplash"')
    expect(formatted).toContain("navTitle: Unsplash photos\n")
    expect(parseDocFile(formatted, "a.md")).toEqual(parseDocFile(source, "a.md"))
  })

  it("reads a doc with no hero image", () => {
    const bare = source
      .replace("heroImage: unsplash-photos-hero.webp\n", "")
      .replace("heroAlt: The search\n", "")
    const { meta } = parseDocFile(bare, "a.md")
    expect(meta.heroImage).toBeUndefined()
    expect(formatDocFile({ meta, body: "Hi." })).not.toContain("hero")
  })

  it("reads and writes the part of the hero image to keep", () => {
    const { meta } = parseDocFile(
      source.replace("heroAlt: The search\n", "heroAlt: The search\nheroFocus: 0 50\n"),
      "doc.md",
    )
    expect(parseFocus(meta.heroFocus!)).toEqual({ focalX: 0, focalY: 50 })
    expect(formatDocFile({ meta, body: "Hi." })).toContain("heroFocus: 0 50\n")
  })

  it("reads a doc's tour", () => {
    const withTour = source.replace("---\n\n", "tour: articles\n---\n\n")
    const { meta } = parseDocFile(withTour, "a.md")
    expect(meta.tour).toBe("articles")
    expect(formatDocFile({ meta, body: "Hi." })).toContain("tour: articles\n")
  })

  it("reads who wrote a doc, when it isn't Claude", () => {
    const signed = source.replace("---\n\n", "writtenBy: Sam Writer\n---\n\n")
    const { meta } = parseDocFile(signed, "a.md")
    expect(meta.writtenBy).toBe("Sam Writer")
    expect(formatDocFile({ meta, body: "Hi." })).toContain("writtenBy: Sam Writer\n")
  })

  it.each([
    ["no front matter", "Just text", /no front matter/],
    [
      "an unknown key",
      source.replace("navTitle", "navTitel"),
      /unknown front matter key "navTitel"/,
    ],
    ["a missing key", source.replace("summary:", "sumary:"), /unknown front matter key/],
    [
      "a hero image with no alt text",
      source.replace("heroAlt: The search\n", ""),
      /needs "heroAlt"/,
    ],
    [
      "a focus that isn't two percentages",
      source.replace("heroAlt: The search\n", "heroAlt: The search\nheroFocus: 0 101\n"),
      /"heroFocus" should be two percentages/,
    ],
    [
      "a focus with no hero image",
      source.replace(/heroImage: .*\nheroAlt: .*\n/, "heroFocus: 0 50\n"),
      /"heroFocus" needs a hero image/,
    ],
    [
      "a date that isn't a day",
      source.replace("2026-10-18", "18 Oct"),
      /"publishedAt" should be a day/,
    ],
    ["a role that doesn't exist", source.replace("writer,", "wizard,"), /list of roles/],
    [
      "a table of contents that isn't on or off",
      source.replace(": false", ": no"),
      /true or false/,
    ],
    [
      "a tour that isn't a key",
      source.replace("---\n\n", "tour: [articles]\n---\n\n"),
      /tour's key/,
    ],
    [
      "a writer that isn't a name",
      source.replace("---\n\n", "writtenBy: [Sam]\n---\n\n"),
      /"writtenBy" should be a name/,
    ],
  ])("refuses %s", (_, text, message) => {
    expect(() => parseDocFile(text, "a.md")).toThrow(message)
  })
})

describe("image lines", () => {
  it("finds pictures on lines of their own, not inline ones", () => {
    expect(imagesIn("![One](a.png)\ntext ![Two](b.png)\n![Three \\] x](c.png)")).toEqual([
      { alt: "One", file: "a.png" },
      { alt: "Three ] x", file: "c.png" },
    ])
  })

  it("writes what it reads", () => {
    const image = { alt: "A [bracketed] alt", file: "a.png" }
    expect(parseImageLine(formatImageLine(image))).toEqual(image)
  })
})
