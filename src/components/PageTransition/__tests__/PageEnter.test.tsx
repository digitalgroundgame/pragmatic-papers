import { readFileSync } from "node:fs"
import path from "node:path"

import { isValidElement, ViewTransition, type ReactElement, type ViewTransitionProps } from "react"
import { describe, expect, it } from "vitest"

import { PageEnter, PINNED_HEADER_CLASS } from "../index"

describe("PageEnter", () => {
  it("fades its children in when they arrive, and animates nothing else", () => {
    const child = <h1>Title</h1>
    const node = PageEnter({ children: child })
    expect(isValidElement(node)).toBe(true)
    const element = node as ReactElement<ViewTransitionProps>
    expect(element.type).toBe(ViewTransition)
    expect(element.props.enter).toBe("page-enter")
    expect(element.props.default).toBe("none")
    expect(element.props.name).toBeUndefined()
    expect(element.props.children).toBe(child)
  })
})

describe("pages that fade in", () => {
  // React runs `enter` only for a ViewTransition above every DOM element of what was inserted,
  // so the wrapper has to be the outermost element the page returns.
  it.each(["articles", "volumes"])("/%s/[slug] returns PageEnter outermost", (section) => {
    const source = readFileSync(
      path.join(process.cwd(), "src/app/(frontend)", section, "[slug]/page.tsx"),
      "utf8",
    )
    expect(source).toMatch(/\n {2}return \(\n {4}<PageEnter>\n/)
    expect(source).toMatch(/\n {4}<\/PageEnter>\n {2}\)\n}\n?$/)
  })
})

describe("the pinned header", () => {
  it.each(["Component.tsx", "MinimalHeader.tsx"])("src/Header/%s pins its <header>", (file) => {
    const source = readFileSync(path.join(process.cwd(), "src/Header", file), "utf8")
    expect(source).toMatch(/<header className=\{cn\([^)]*PINNED_HEADER_CLASS\)\}>/)
  })

  it("names the header's transition, and globals.css keeps it still", () => {
    expect(PINNED_HEADER_CLASS).toBe("[view-transition-name:site-header]")
    const css = readFileSync(path.join(process.cwd(), "src/app/(frontend)/globals.css"), "utf8")
    expect(css).toMatch(/::view-transition-group\(site-header\) \{\s*animation: none;/)
    expect(css).toMatch(
      /::view-transition-old\(site-header\),\s*::view-transition-new\(site-header\) \{\s*animation: none;/,
    )
    expect(css).not.toMatch(/::view-transition-old\(site-header\) \{\s*display: none/)
  })
})
