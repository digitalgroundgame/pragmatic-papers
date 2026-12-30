import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { createLocalReq, type Payload } from "payload"

import type { User } from "@/payload-types"
import { DOCS_ACCOUNT, findDocsAccount } from "@/plugins/docs/docsAccount"
import {
  dismissRepoChangesEndpoint,
  repoChangesEndpoint,
  takeOverEndpoint,
} from "@/plugins/docs/ownership"
import { readBaseline, saveBaseline } from "@/plugins/docs/repoChanges"
import { DOCS_DIR } from "@/plugins/docs/repoDocFiles"
import { syncRepoDocs } from "@/plugins/docs/syncRepoDocs"
import { createUser, getPayload, type Role } from "./helpers/testUsers"

const { revalidatePath, revalidateTag } = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidatePath, revalidateTag }))

// The repo's own doc with a picture in it, loaded from a copy so the test can change it, in a
// tree of its own: an area and a section, each a doc of its own.
const SLUG = "media"
const SOURCE = "content"
const AREA = "sync-test-area"
const SECTION = "sync-test-section"
const PARENTS = [AREA, SECTION]

type Result = Awaited<ReturnType<typeof syncRepoDocs>>
/** What a load did to the test's own docs, leaving out its area and section. */
const own = (result: Result): Result =>
  Object.fromEntries(
    Object.entries(result).map(([key, slugs]: [string, string[]]) => [
      key,
      slugs.filter((slug) => !PARENTS.includes(slug)),
    ]),
  ) as unknown as Result

describe("syncRepoDocs", () => {
  let payload: Payload
  let dir: string
  let folder: string
  const ctx = { disableRevalidate: true }

  const findDoc = async () =>
    (
      await payload.find({
        collection: "docs",
        depth: 2,
        draft: true,
        overrideAccess: true,
        where: { slug: { equals: SLUG } },
      })
    ).docs[0]

  const loadedMedia = async () =>
    (
      await payload.find({
        collection: "media",
        depth: 0,
        overrideAccess: true,
        where: { filename: { like: `-${SLUG}-` } },
      })
    ).docs

  beforeAll(async () => {
    payload = await getPayload()
    dir = await mkdtemp(path.join(tmpdir(), "docs-"))
    folder = path.join(dir, AREA, SECTION)
    await mkdir(folder, { recursive: true })
    const intro = (title: string) =>
      `---\ntitle: ${title}\nsummary: The ${title.toLowerCase()}.\npublishedAt: 2026-10-25\n---\n\nIntro.\n`
    await writeFile(path.join(dir, `${AREA}.md`), intro("Test area"))
    await writeFile(path.join(dir, AREA, `${SECTION}.md`), intro("Test section"))
    for (const name of await readdir(path.join(DOCS_DIR, SOURCE))) {
      if (name.startsWith(`${SLUG}.`) || name.startsWith(`${SLUG}-`)) {
        await cp(path.join(DOCS_DIR, SOURCE, name), path.join(folder, name))
      }
    }
    await payload.delete({
      collection: "docs",
      overrideAccess: true,
      context: ctx,
      where: { slug: { in: [SLUG, ...PARENTS] } },
    })
    await payload.kv.delete(`doc-source:docs:${SLUG}`)
  })

  afterAll(async () => {
    await payload.delete({
      collection: "docs",
      overrideAccess: true,
      context: ctx,
      where: { slug: { in: [SLUG, ...PARENTS, "dropped"] } },
    })
    await payload.kv.delete(`doc-source:docs:${SLUG}`)
    await rm(dir, { recursive: true, force: true })
  })

  const sync = () => syncRepoDocs(payload, { dir })

  it("syncs nothing from a folder that isn't there", async () => {
    expect(await syncRepoDocs(payload, { dir: path.join(dir, "missing") })).toEqual({
      created: [],
      updated: [],
      unchanged: [],
      owned: [],
      repoChanged: [],
      deleted: [],
      unpublished: [],
    })
  })

  it("creates a new doc published and credited to the docs account, with its pictures uploaded to Media", async () => {
    const result = await sync()
    // Its area and section first, so it's filed under the section.
    expect(result.created).toEqual([AREA, SECTION, SLUG])

    const doc = await findDoc()
    expect(doc?._status).toBe("published")
    const section = doc?.parent
    expect(typeof section === "object" && section?.slug).toBe(SECTION)
    // Under the section, under the area.
    expect(doc?.breadcrumbs?.at(-1)?.url).toBe(`/docs/${AREA}/${SECTION}/${SLUG}`)
    expect(doc?.publishedAt?.slice(0, 10)).toBe("2026-09-28")

    const media = await loadedMedia()
    const hero = doc?.heroImage
    expect(typeof hero === "object" && hero?.filename).toMatch(
      new RegExp(`^docs-[0-9a-f]{8}-${SLUG}-hero`),
    )
    const pictures = media.filter((item) => typeof hero !== "object" || item.id !== hero?.id)
    expect(pictures).toHaveLength(2)
    expect(JSON.stringify(doc?.content)).toContain(`"filename":"${pictures[0]!.filename}"`)
    expect(doc?.content.root.children[0]).toMatchObject({ type: "paragraph" })

    expect(doc?.syncedFromRepo).toBe(true)
    const author = doc?.author
    expect(typeof author === "object" && author?.email).toBe(DOCS_ACCOUNT.email)
  })

  it("leaves synced docs alone when nothing changed, and republishes one whose file did", async () => {
    expect(own(await sync()).unchanged).toEqual([SLUG])
    const file = path.join(folder, `${SLUG}.md`)
    const source = await readFile(file, "utf8")
    await writeFile(file, source.replace(/^summary: .*$/m, "summary: Rewritten in the repo."))
    expect(own(await sync()).updated).toEqual([SLUG])
    const doc = await findDoc()
    expect(doc?.summary).toBe("Rewritten in the repo.")
    expect(doc?._status).toBe("published")
  })

  it("sets the focal point of a picture an earlier deploy uploaded, and leaves the rest of it", async () => {
    const file = path.join(folder, `${SLUG}.md`)
    const source = await readFile(file, "utf8")
    const hero = async () => {
      const image = (await findDoc())?.heroImage
      if (!image || typeof image !== "object") throw new Error("The doc has no hero image")
      return image
    }
    const before = await hero()
    await writeFile(file, source.replace(/^(heroAlt: .*)$/m, "$1\nheroFocus: 0 40"))
    expect(own(await sync()).updated).toEqual([SLUG])
    const { focalX, focalY, id, alt, url, sizes } = await hero()
    expect({ focalX, focalY }).toEqual({ focalX: 0, focalY: 40 })
    expect({ id, alt, url, sizes }).toEqual({
      id: before.id,
      alt: before.alt,
      url: before.url,
      sizes: before.sizes,
    })

    await writeFile(file, source)
    expect(own(await sync()).updated).toEqual([SLUG])
    const { focalX: x, focalY: y } = await hero()
    expect({ x, y }).toEqual({ x: 50, y: 50 })
  })

  describe("who may change synced docs", () => {
    const users = {} as Record<Role, User>
    beforeAll(async () => {
      for (const role of ["admin", "chief-editor", "editor", "writer", "narrator"] as Role[]) {
        users[role] = await createUser(role)
      }
    })

    const edit = async (role: Role) => {
      const doc = await findDoc()
      return payload
        .update({
          collection: "docs",
          id: doc!.id,
          data: { summary: `Edited by ${role}.` },
          context: ctx,
          overrideAccess: false,
          user: users[role],
        })
        .then(
          () => "saved",
          () => "refused",
        )
    }

    const takeOver = async (role: Role) => {
      const doc = await findDoc()
      const req = await createLocalReq({ user: users[role] }, payload)
      req.routeParams = { id: String(doc!.id) }
      return (await takeOverEndpoint.handler(req)).status
    }

    it.each(["admin", "chief-editor", "editor", "writer", "narrator"] as Role[])(
      "refuses edits from %s while the repo writes it",
      async (role) => {
        expect(await edit(role)).toBe("refused")
      },
    )

    it.each(["writer", "narrator"] as Role[])("refuses a take-over from %s", async (role) => {
      expect(await takeOver(role)).toBe(403)
      expect((await findDoc())?.syncedFromRepo).toBe(true)
    })

    it("lets an editor take it over, after which it's theirs and deploys leave it", async () => {
      expect(await takeOver("editor")).toBe(200)
      const doc = await findDoc()
      expect(doc?.syncedFromRepo).toBe(false)
      const author = doc?.author
      expect(typeof author === "object" && author?.id).toBe(users.editor.id)
      // Published as it was, for them to rewrite.
      expect(doc?._status).toBe("published")
      expect(doc?.summary).toBe("Rewritten in the repo.")

      expect(await edit("editor")).toBe("saved")
      expect(await edit("writer")).toBe("refused")
      expect(await takeOver("chief-editor")).toBe(409)

      expect(own(await sync()).owned).toEqual([SLUG])
      expect((await findDoc())?.summary).toBe("Edited by editor.")
    })

    it("leaves a taken-over doc alone after its editor unpublishes it", async () => {
      const doc = await findDoc()
      await payload.update({
        collection: "docs",
        id: doc!.id,
        data: { _status: "draft" },
        context: ctx,
        overrideAccess: false,
        user: users.editor,
      })
      expect(own(await sync()).owned).toEqual([SLUG])
      const after = await findDoc()
      expect(after?.syncedFromRepo).toBe(false)
      expect(after?.summary).toBe("Edited by editor.")
    })

    it("never hands a taken-over doc back by an update or a restore", async () => {
      const doc = await findDoc()
      await payload.update({
        collection: "docs",
        id: doc!.id,
        data: { syncedFromRepo: true, author: users.writer.id, sourceHash: "x", writtenBy: "Sam" },
        context: ctx,
        overrideAccess: false,
        user: users.editor,
      })
      // The version the sync published, from before the take-over.
      const { docs: versions } = await payload.findVersions({
        collection: "docs",
        where: {
          parent: { equals: doc!.id },
          "version.syncedFromRepo": { equals: true },
        },
        sort: "createdAt",
        limit: 1,
      })
      expect(versions).toHaveLength(1)
      await payload.restoreVersion({
        collection: "docs",
        id: versions[0]!.id,
        context: ctx,
        overrideAccess: false,
        user: users.editor,
      })
      const after = await findDoc()
      expect(after?.syncedFromRepo).toBe(false)
      expect(typeof after?.author === "object" && after?.author?.id).toBe(users.editor.id)
      expect(after?.sourceHash).toBeFalsy()
      expect(own(await sync()).owned).toEqual([SLUG])
    })

    const ask = async (role: Role, endpoint: typeof repoChangesEndpoint, body?: unknown) => {
      const doc = await findDoc()
      const req = await createLocalReq({ user: users[role] }, payload)
      req.routeParams = { id: String(doc!.id) }
      req.json = async () => body
      return endpoint.handler(req)
    }

    it("shows its editor what the repo changed since they took it over, until they dismiss it", async () => {
      // Take over kept the copy this release ships, which the endpoint reads from the app's own
      // docs folder; this test syncs from a copy of it, so that copy stands in.
      const shipped = await readFile(path.join(DOCS_DIR, SOURCE, `${SLUG}.md`), "utf8")
      expect((await readBaseline(payload, SLUG))?.source).toBe(shipped)
      const file = path.join(folder, `${SLUG}.md`)
      const taken = await readFile(file, "utf8")
      await saveBaseline(payload, SLUG, { source: taken })
      expect(own(await sync()).repoChanged).toEqual([])

      await writeFile(file, taken.replace("summary: Rewritten in the repo.", "summary: Again."))
      expect(own(await sync()).repoChanged).toEqual([SLUG])
      // Readers keep the editor's copy.
      expect((await findDoc())?.summary).not.toBe("Again.")

      expect((await ask("writer", repoChangesEndpoint)).status).toBe(403)
      const response = await ask("editor", repoChangesEndpoint)
      expect(response.status).toBe(200)
      const { changes } = (await response.json()) as { changes: { diff: string; since: string } }
      expect(changes.diff).toContain("-summary: Rewritten in the repo.")
      expect(changes.diff).toContain("+summary: Again.")

      expect((await ask("writer", dismissRepoChangesEndpoint, changes)).status).toBe(403)
      expect((await ask("editor", dismissRepoChangesEndpoint, {})).status).toBe(400)
      // Changes a deploy made after the page loaded aren't dismissed with the ones it showed.
      expect((await ask("editor", dismissRepoChangesEndpoint, { diff: "older" })).status).toBe(409)
      expect(await (await ask("editor", dismissRepoChangesEndpoint, changes)).json()).toEqual({
        dismissed: true,
      })
      expect(await (await ask("editor", repoChangesEndpoint)).json()).toEqual({ changes: null })
      expect(own(await sync()).repoChanged).toEqual([])
      await writeFile(file, taken)
    })
  })

  it("credits a doc an editor writes in the admin to them", async () => {
    const editor = await createUser("editor")
    const doc = await payload.create({
      collection: "docs",
      context: ctx,
      overrideAccess: false,
      user: editor,
      draft: true,
      data: {
        title: "An editor's doc",
        summary: "Written in the admin.",
        publishedAt: "2026-12-17",
        slug: "sync-test-editors-doc",
        content: {
          root: { type: "root", children: [], direction: null, format: "", indent: 0, version: 1 },
        },
      },
    })
    expect(typeof doc.author === "object" ? doc.author?.id : doc.author).toBe(editor.id)
    expect(doc.syncedFromRepo).toBe(false)
    await payload.delete({ collection: "docs", id: doc.id, overrideAccess: true, context: ctx })
  })

  it("makes a duplicate of a synced doc its editor's own", async () => {
    const editor = await createUser("editor")
    const copy = await payload.create({
      collection: "docs",
      context: ctx,
      overrideAccess: false,
      user: editor,
      draft: true,
      data: {
        title: "A copy",
        summary: "Duplicated in the admin.",
        publishedAt: "2026-12-17",
        slug: "sync-test-copy",
        syncedFromRepo: true,
        sourceHash: "copied",
        content: {
          root: { type: "root", children: [], direction: null, format: "", indent: 0, version: 1 },
        },
      },
    })
    expect(copy.syncedFromRepo).toBe(false)
    expect(copy.sourceHash ?? null).toBeNull()
    await payload.delete({ collection: "docs", id: copy.id, overrideAccess: true, context: ctx })
  })

  it("uses one docs account however often it syncs", async () => {
    const { totalDocs } = await payload.count({
      collection: "users",
      overrideAccess: true,
      where: { email: { equals: DOCS_ACCOUNT.email } },
    })
    expect(totalDocs).toBe(1)
    expect(await findDocsAccount(payload)).not.toBeNull()
  })

  it("lets an editor delete a synced doc only once the repo has dropped it", async () => {
    const file = path.join(folder, "retired.md")
    await writeFile(
      file,
      "---\ntitle: Retired\nsummary: Soon gone.\npublishedAt: 2026-10-25\n---\n\nText.\n",
    )
    expect(own(await sync()).created).toEqual(["retired"])
    const editor = await createUser("editor")
    const remove = async () =>
      (
        await payload.delete({
          collection: "docs",
          context: ctx,
          overrideAccess: false,
          user: editor,
          where: { slug: { equals: "retired" } },
        })
      ).docs.length

    expect(await remove()).toBe(0)
    await rm(file)
    expect(own(await sync()).unpublished).toEqual(["retired"])
    expect(await remove()).toBe(1)
  })

  it("unpublishes synced docs the repo dropped", async () => {
    await writeFile(
      path.join(folder, "dropped.md"),
      "---\ntitle: Dropped\nsummary: Soon gone.\npublishedAt: 2026-10-25\n---\n\nText.\n",
    )
    expect(own(await sync()).created).toEqual(["dropped"])
    await rm(path.join(folder, "dropped.md"))
    expect(own(await sync()).unpublished).toEqual(["dropped"])
    const { docs } = await payload.find({
      collection: "docs",
      overrideAccess: true,
      where: { slug: { equals: "dropped" } },
    })
    expect(docs[0]?._status).toBe("draft")

    // Brought back unchanged (a revert), it's published again.
    await writeFile(
      path.join(folder, "dropped.md"),
      "---\ntitle: Dropped\nsummary: Soon gone.\npublishedAt: 2026-10-25\n---\n\nText.\n",
    )
    expect(own(await sync()).updated).toEqual(["dropped"])
    const { docs: restored } = await payload.find({
      collection: "docs",
      overrideAccess: true,
      where: { slug: { equals: "dropped" } },
    })
    expect(restored[0]?._status).toBe("published")
    await payload.delete({
      collection: "docs",
      overrideAccess: true,
      context: ctx,
      where: { slug: { equals: "dropped" } },
    })
  })

  it("reuses a PNG it uploaded, though Media stored it as WebP", async () => {
    const copy = `${SLUG}-hero-copy.png`
    await cp(path.join(folder, `${SLUG}-hero.webp`), path.join(folder, copy))
    const source = await readFile(path.join(DOCS_DIR, SOURCE, `${SLUG}.md`), "utf8")
    const withPng = source.replace(/^heroImage: .*$/m, `heroImage: ${copy}`)
    await writeFile(path.join(folder, "another.md"), withPng)
    await writeFile(path.join(folder, "and-another.md"), withPng)
    expect(own(await sync()).created).toEqual(["and-another", "another"])

    const copies = (await loadedMedia()).filter((item) => item.filename?.includes("hero-copy"))
    expect(copies).toHaveLength(1)
    expect(copies[0]!.filename).toMatch(/\.webp$/)

    await payload.delete({
      collection: "docs",
      overrideAccess: true,
      context: ctx,
      where: { slug: { in: ["another", "and-another"] } },
    })
  })
})
