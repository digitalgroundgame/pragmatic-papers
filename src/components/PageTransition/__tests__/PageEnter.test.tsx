import { readFileSync } from "node:fs"
import path from "node:path"

import { isValidElement, ViewTransition, type ReactElement, type ViewTransitionProps } from "react"
import { describe, expect, it } from "vitest"

import { PageEnter } from "../index"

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
