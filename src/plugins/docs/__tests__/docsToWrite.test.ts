import type { Payload } from "payload"
import { describe, expect, it, vi } from "vitest"

import type { User } from "@/payload-types"

import { listBody, withItem } from "../../../../scripts/docs-to-write"
import { type DocsToWriteList, docsToWriteNotifications } from "../docsToWrite"
import { afterVersion, isReleaseTitle, listed, unwritten } from "../docsToWriteList"

const warn = vi.fn()
const payload = { logger: { warn } } as unknown as Payload
const user = (roles: User["roles"]) => ({ id: 1, roles }) as User

// Built by the workflow's own script, so the bell reads what it writes.
const body = [
  [1550, "#1550 feat: pins · [brief](https://b/1) (update a doc)"],
  [1552, "#1552 feat: ticker · [brief](https://b/2) (new doc)"],
  [1560, "#1560 feat: polls · [brief](https://b/3) (probably no doc needed)"],
].reduce<string>(
  (text, [pr, line]) => withItem(text, pr as number, line as string),
  listBody("2.11.0"),
)

const list = (overrides: Partial<DocsToWriteList> = {}): DocsToWriteList => ({
  number: 1601,
  title: "Docs to write for v2.12.0",
  body: body.replace("- [ ] #1550", "- [x] #1550"),
  url: "https://github.com/o/r/issues/1601",
  updatedAt: "2026-12-03T20:00:00Z",
  ...overrides,
})

describe("unwritten", () => {
  it("lists the features nobody has ticked off", () => {
    expect(unwritten(list().body)).toEqual([1552, 1560])
    expect(unwritten(body)).toEqual([1550, 1552, 1560])
  })

  it("reads nothing outside the items or from a body without them", () => {
    expect(unwritten("- [ ] #12 a stray box")).toEqual([])
    expect(unwritten(`- [ ] #12 above\n${listBody("2.11.0")}`)).toEqual([])
  })
})

describe("listed", () => {
  it("counts every feature on the list, ticked off or not", () => {
    expect(listed(list().body)).toBe(3)
    expect(listed(`- [ ] #12 above\n${listBody("2.11.0")}`)).toBe(0)
  })
})

describe("afterVersion and isReleaseTitle", () => {
  it("read the candidate a list came after, and whether its release is named", () => {
    expect(afterVersion(body)).toBe("2.11.0")
    expect(afterVersion("no marker")).toBeNull()
    expect(isReleaseTitle("Docs to write for v2.12.0")).toBe(true)
    expect(isReleaseTitle("Docs to write: features merged after v2.11.0")).toBe(false)
  })
})

describe("docsToWriteNotifications", () => {
  const source = (lists: DocsToWriteList[] | Error) =>
    docsToWriteNotifications({
      lists: () => (lists instanceof Error ? Promise.reject(lists) : Promise.resolve(lists)),
    })

  it("tells editors how many features on each list still need a doc", async () => {
    const items = await source([list()]).itemsFor({ payload, user: user(["editor"]) })
    expect(items).toEqual([
      {
        id: "1601:3",
        title: "2 features need a help doc",
        summary: "Docs to write for v2.12.0. Each has research notes to write it from.",
        href: "https://github.com/o/r/issues/1601",
        date: "2026-12-03T20:00:00Z",
      },
    ])
  })

  it("says one feature, and leaves out a list that's all written", async () => {
    const one = list({ body: body.replace(/- \[ \] #15(50|52)/g, "- [x] #15$1") })
    const done = list({ number: 1500, body: body.replace(/- \[ \]/g, "- [x]") })
    const items = await source([one, done]).itemsFor({ payload, user: user(["admin"]) })
    expect(items.map((item) => item.title)).toEqual(["1 feature needs a help doc"])
  })

  it("comes back unread when a feature is added, not when one is ticked off", async () => {
    const id = async (l: DocsToWriteList) =>
      (await source([l]).itemsFor({ payload, user: user(["editor"]) }))[0]?.id
    // PRs merge out of number order, and a rerun by hand adds an older one.
    const higher = list({ body: withItem(list().body, 1570, "#1570 feat: more") })
    const lower = list({ body: withItem(list().body, 1525, "#1525 feat: older") })
    expect(await id(higher)).not.toBe(await id(list()))
    expect(await id(lower)).not.toBe(await id(list()))
    // Ticking off the highest-numbered feature, or any other, keeps it read.
    const highest = list({ body: list().body.replace("- [ ] #1560", "- [x] #1560") })
    const other = list({ body: list().body.replace("- [ ] #1552", "- [x] #1552") })
    expect(await id(highest)).toBe(await id(list()))
    expect(await id(other)).toBe(await id(list()))
  })

  it("tells nobody else: writers, narrators and members", async () => {
    for (const roles of [["writer"], ["narrator"], ["member"]] as User["roles"][]) {
      expect(await source([list()]).itemsFor({ payload, user: user(roles) })).toEqual([])
    }
  })

  it("shows nothing and logs when GitHub can't be read", async () => {
    expect(await source(new Error("403")).itemsFor({ payload, user: user(["editor"]) })).toEqual([])
    expect(warn).toHaveBeenCalledWith(expect.anything(), "Couldn't read the Docs to write lists")
  })
})
