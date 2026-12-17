import { isValidElement, ViewTransition, type ReactElement, type ViewTransitionProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type * as React_ from "react"

// React's `cache` only memoizes inside a server render; stand in one request's cache.
const request = vi.hoisted(() => ({ claimed: new Set<string>() }))
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof React_>()),
  cache: () => () => request.claimed,
}))

const { SharedElement } = await import("../index")

const child = <h2>Title</h2>

function transitionProps(node: React.ReactNode): ViewTransitionProps {
  expect(isValidElement(node)).toBe(true)
  const element = node as ReactElement<ViewTransitionProps>
  expect(element.type).toBe(ViewTransition)
  return element.props
}

beforeEach(() => {
  request.claimed = new Set()
})

describe("SharedElement", () => {
  it("names its child for the page at the path, morphing only as a pair", () => {
    const props = transitionProps(
      SharedElement({ path: "/articles/the-case", part: "image", children: child }),
    )
    expect(props.name).toBe("articles-the-case-image")
    expect(props.share).toBe("morph-image")
    expect(props.default).toBe("none")
    expect(props.children).toBe(child)
  })

  it("passes its child through for a page that doesn't take part", () => {
    expect(SharedElement({ path: "/topics/economy", part: "title", children: child })).toBe(child)
  })

  it("names only the first element of a page to ask for a name", () => {
    const first = SharedElement({ path: "/volumes/56", part: "title", children: child })
    const second = SharedElement({ path: "/volumes/56", part: "title", children: child })
    expect(transitionProps(first).name).toBe("volumes-56-title")
    expect(second).toBe(child)
    // Another part of the same page is a name of its own.
    const image = SharedElement({ path: "/volumes/56", part: "image", children: child })
    expect(transitionProps(image).name).toBe("volumes-56-image")
  })
})
