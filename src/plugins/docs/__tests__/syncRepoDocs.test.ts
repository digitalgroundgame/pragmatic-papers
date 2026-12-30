import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import type { Payload } from "payload"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { RepoBaseline } from "../repoChanges"
import { mediaFilename } from "../repoDoc"
import { listDocFiles } from "../repoDocFiles"
import { planRepoDoc, syncRepoDocs } from "../syncRepoDocs"

const { revalidateDocs } = vi.hoisted(() => ({ revalidateDocs: vi.fn() }))
vi.mock("../revalidateDoc", () => ({
  DOCS_CACHE_TAG: "docs",
  revalidateDocs,
  revalidateDoc: vi.fn(),
  revalidateDocDelete: vi.fn(),
}))

// The editor's own conversion is tested against the real config in markdown.test.ts.
vi.mock("../markdown", () => ({
  docsEditorConfig: () => ({}),
  markdownToContent: (_slug: string, body: string) => ({
    root: {
      children: body.split("\n").flatMap((line) => {
        const image = /^!\[(.*)\]\((.*)\)$/.exec(line)
        return image ? [{ type: "upload", value: { $media: image[2], alt: image[1] } }] : []
      }),
    },
  }),
}))

const image = Buffer.from("not really a png")
const hero = Buffer.from("not really a hero image either")
const source = `---
title: Experiments
summary: Switch beta features on per site.
publishedAt: 2026-10-09
heroImage: experiments-hero.png
heroAlt: Switches
---

![Drawer](experiments-drawer.png)
`

const ACCOUNT = 77

let dir: string

type FakeDoc = Record<string, unknown> & { id: number; slug: string }

interface FakeOptions {
  docs?: FakeDoc[]
  media?: Record<string, unknown>[]
  /** Whether the docs account exists yet. */
  account?: boolean
  /** Slugs recorded as seeded before. */
  seeded?: string[]
  /** Ids with a published version. */
  published?: number[]
  /** The key-value store, beyond the seeded slugs. */
  store?: Map<string, unknown>
}

/**
 * A Payload whose find answers from `docs` (by slug, or the synced ones), `media` and the users (only
 * the docs account), and which records what was written.
 */
const fakePayload = ({
  docs = [],
  media = [],
  account = true,
  seeded = [],
  published = [],
  store = new Map<string, unknown>(),
}: FakeOptions = {}) => {
  let nextDoc = 1
  const payload = {
    find: vi.fn(
      async ({
        collection,
        where,
      }: {
        collection: string
        where?: { slug?: { equals?: string }; syncedFromRepo?: { equals?: boolean } }
      }) => {
        if (collection === "media") return { docs: media }
        if (collection === "users") return { docs: account ? [{ id: ACCOUNT }] : [] }
        if (where?.syncedFromRepo) return { docs: docs.filter((doc) => doc.syncedFromRepo) }
        return { docs: docs.filter((doc) => doc.slug === where?.slug?.equals) }
      },
    ),
    countVersions: vi.fn(
      async ({ where }: { where: { and: [{ parent: { equals: number } }, unknown] } }) => ({
        totalDocs: published.includes(where.and[0].parent.equals) ? 1 : 0,
      }),
    ),
    create: vi.fn(async ({ collection }: { collection: string }) => ({
      id: collection === "media" ? 41 : collection === "users" ? ACCOUNT : nextDoc++,
    })),
    update: vi.fn(async () => ({})),
    delete: vi.fn(async () => ({})),
    db: { updateOne: vi.fn(async () => null) },
    kv: {
      get: vi.fn(async (key: string) => store.get(key) ?? null),
      has: vi.fn(
        async (key: string) =>
          store.has(key) || seeded.some((slug) => key === `seeded:docs:${slug}`),
      ),
      set: vi.fn(async (key: string, value: unknown) => void store.set(key, value)),
    },
    logger: { warn: vi.fn() },
  }
  return payload as typeof payload & Payload
}

const docWrites = (payload: ReturnType<typeof fakePayload>, method: "create" | "update") =>
  (
    payload[method].mock.calls as unknown as [
      { collection: string; data: Record<string, unknown> },
    ][]
  )
    .map(([args]) => args)
    .filter((args) => args.collection === "docs")

beforeEach(async () => {
  vi.clearAllMocks()
  dir = await mkdtemp(path.join(tmpdir(), "docs-"))
  await writeFile(path.join(dir, "experiments.md"), source)
  await writeFile(path.join(dir, "experiments-drawer.png"), image)
  await writeFile(path.join(dir, "experiments-hero.png"), hero)
})

afterEach(() => rm(dir, { recursive: true, force: true }))

const empty = {
  created: [],
  updated: [],
  unchanged: [],
  owned: [],
  repoChanged: [],
  deleted: [],
  unpublished: [],
}

describe("planRepoDoc", () => {
  const plan = (existing: Parameters<typeof planRepoDoc>[0]["existing"], seeded = false) =>
    planRepoDoc({ existing, seeded, hash: "new", localSeed: false })

  it("creates a doc the site has never had", () => {
    expect(plan(null)).toBe("create")
  })

  it("leaves a repo doc an editor deleted deleted, except in the local seed", () => {
    expect(plan(null, true)).toBe("deleted")
    expect(planRepoDoc({ existing: null, seeded: true, hash: "new", localSeed: true })).toBe(
      "create",
    )
  })

  it("updates a synced doc whose file changed, and leaves one that didn't", () => {
    const published = { _status: "published" as const, everPublished: true }
    expect(plan({ syncedFromRepo: true, sourceHash: "old", ...published })).toBe("update")
    expect(plan({ syncedFromRepo: true, sourceHash: "new", ...published })).toBe("unchanged")
  })

  it("republishes a synced doc that's unpublished, though its file is the same", () => {
    expect(
      plan({ syncedFromRepo: true, sourceHash: "new", _status: "draft", everPublished: true }),
    ).toBe("update")
  })

  it("never adopts a doc with an author, though it has a hash and was never published", () => {
    expect(
      plan({ syncedFromRepo: false, sourceHash: "seeded", author: 4, everPublished: false }),
    ).toBe("owned")
  })

  it("never touches a doc a person writes", () => {
    expect(plan({ syncedFromRepo: false, sourceHash: null, everPublished: true })).toBe("owned")
    expect(plan({ syncedFromRepo: false, sourceHash: null, everPublished: false })).toBe("owned")
  })

  it("adopts a draft an earlier deploy seeded that nobody published, but not one they did", () => {
    expect(plan({ syncedFromRepo: false, sourceHash: "seeded", everPublished: false })).toBe(
      "update",
    )
    expect(plan({ syncedFromRepo: false, sourceHash: "seeded", everPublished: true })).toBe("owned")
  })
})

describe("syncRepoDocs", () => {
  it("warns and syncs nothing where the folder doesn't exist", async () => {
    const payload = fakePayload()
    await expect(syncRepoDocs(payload, { dir: path.join(dir, "missing") })).resolves.toEqual(empty)
    expect(payload.logger.warn).toHaveBeenCalledWith(expect.stringContaining("doesn't exist"))
    expect(payload.find).not.toHaveBeenCalled()
    expect(payload.update).not.toHaveBeenCalled()
  })

  it("creates a doc published and credited to the docs account, with its files uploaded", async () => {
    const payload = fakePayload()
    await expect(syncRepoDocs(payload, { dir })).resolves.toEqual({
      ...empty,
      created: ["experiments"],
    })
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "media",
        data: { alt: "Drawer" },
        file: expect.objectContaining({
          name: mediaFilename("experiments-drawer.png", image),
          mimetype: "image/png",
        }),
      }),
    )
    expect(payload.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        collection: "docs",
        context: { disableRevalidate: true },
        data: expect.objectContaining({
          slug: "experiments",
          parent: null,
          revisedAt: null,
          navTitle: null,
          writtenBy: null,
          _status: "published",
          author: ACCOUNT,
          syncedFromRepo: true,
          sourceHash: expect.stringMatching(/^[0-9a-f]{64}$/),
          audience: [],
          showTableOfContents: true,
          heroImage: 41,
          content: { root: { children: [{ type: "upload", value: 41 }] } },
        }),
      }),
    )
    expect(payload.kv.set).toHaveBeenCalledWith("seeded:docs:experiments", expect.anything())
    expect(revalidateDocs).toHaveBeenCalledOnce()
  })

  it("uploads every file, though the storage plugin leaves a skip flag on the context", async () => {
    const payload = fakePayload()
    const uploaded: string[] = []
    const create = payload.create.getMockImplementation()!
    payload.create.mockImplementation(async (args) => {
      const { context, file } = args as {
        context?: { skipCloudStorage?: boolean }
        file?: { name: string }
      }
      if (context && file && !context.skipCloudStorage) {
        uploaded.push(file.name)
        context.skipCloudStorage = true
      }
      return create(args)
    })
    await syncRepoDocs(payload, { dir })
    expect(uploaded).toEqual([
      mediaFilename("experiments-hero.png", hero),
      mediaFilename("experiments-drawer.png", image),
    ])
  })

  it("makes the docs account the first time, with no way to sign in", async () => {
    const payload = fakePayload({ account: false })
    await syncRepoDocs(payload, { dir })
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "users",
        data: expect.objectContaining({
          email: "claude@pragmaticpapers.invalid",
          name: "Claude",
          roles: ["member"],
          password: expect.stringMatching(/^.{40,}$/),
        }),
      }),
    )
  })

  it("reuses a file it already uploaded", async () => {
    const payload = fakePayload({ media: [{ id: 9 }] })
    await syncRepoDocs(payload, { dir })
    expect(docWrites(payload, "create")[0]!.data).toMatchObject({
      heroImage: 9,
      content: { root: { children: [{ type: "upload", value: 9 }] } },
    })
    expect(payload.create.mock.calls.map(([args]) => args.collection)).toEqual(["docs"])
  })

  it.each([
    ["uploads", [], 41],
    ["uploaded before", [{ id: 9 }], 9],
  ])(
    "sets the focal point of a hero image it %s, the middle unless the file gives one",
    async (_, media, id) => {
      const plain = fakePayload({ media })
      await syncRepoDocs(plain, { dir })
      expect(plain.db.updateOne).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ collection: "media", id, data: { focalX: 50, focalY: 50 } }),
      )

      await writeFile(
        path.join(dir, "experiments.md"),
        source.replace("heroAlt: Switches\n", "heroAlt: Switches\nheroFocus: 0 50\n"),
      )
      const payload = fakePayload({ media })
      await syncRepoDocs(payload, { dir })
      expect(payload.db.updateOne).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ collection: "media", id, data: { focalX: 0, focalY: 50 } }),
      )
    },
  )

  it("keeps who wrote a doc when its file names them", async () => {
    await writeFile(
      path.join(dir, "experiments.md"),
      source.replace("---\n\n", "writtenBy: Sam Writer\n---\n\n"),
    )
    const payload = fakePayload()
    await syncRepoDocs(payload, { dir })
    expect(docWrites(payload, "create")[0]!.data).toMatchObject({ writtenBy: "Sam Writer" })
  })

  it("creates a doc with no hero image", async () => {
    await writeFile(
      path.join(dir, "experiments.md"),
      source.replace("heroImage: experiments-hero.png\nheroAlt: Switches\n", ""),
    )
    const payload = fakePayload()
    await syncRepoDocs(payload, { dir })
    expect(docWrites(payload, "create")[0]!.data).toMatchObject({ heroImage: null })
  })

  it("leaves a synced doc that matches the repo, and revalidates nothing", async () => {
    const first = fakePayload()
    await syncRepoDocs(first, { dir })
    const hash = docWrites(first, "create")[0]!.data.sourceHash
    const payload = fakePayload({
      docs: [
        {
          id: 3,
          slug: "experiments",
          syncedFromRepo: true,
          sourceHash: hash,
          _status: "published",
        },
      ],
    })
    vi.clearAllMocks()
    await expect(syncRepoDocs(payload, { dir })).resolves.toEqual({
      ...empty,
      unchanged: ["experiments"],
    })
    expect(payload.update).not.toHaveBeenCalled()
    expect(revalidateDocs).not.toHaveBeenCalled()
  })

  it("republishes a synced doc whose file changed", async () => {
    const payload = fakePayload({
      docs: [
        {
          id: 3,
          slug: "experiments",
          syncedFromRepo: true,
          sourceHash: "old",
          _status: "published",
        },
      ],
    })
    await expect(syncRepoDocs(payload, { dir })).resolves.toEqual({
      ...empty,
      updated: ["experiments"],
    })
    expect(payload.update).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: "docs",
        id: 3,
        data: expect.objectContaining({
          _status: "published",
          author: ACCOUNT,
          syncedFromRepo: true,
        }),
      }),
    )
    expect(payload.create.mock.calls.some(([args]) => args.collection === "docs")).toBe(false)
  })

  it("never touches a doc a person writes, even one with the same slug", async () => {
    const payload = fakePayload({
      docs: [{ id: 3, slug: "experiments", syncedFromRepo: false, sourceHash: null }],
    })
    await expect(syncRepoDocs(payload, { dir })).resolves.toEqual({
      ...empty,
      owned: ["experiments"],
    })
    expect(payload.update).not.toHaveBeenCalled()
    expect(payload.create.mock.calls.some(([args]) => args.collection === "docs")).toBe(false)
  })

  it("tells editors what the repo changed in a doc they took over, in one diff from their copy", async () => {
    const store = new Map<string, unknown>()
    const sync = () =>
      syncRepoDocs(
        fakePayload({
          docs: [{ id: 3, slug: "experiments", syncedFromRepo: false, sourceHash: null }],
          store,
        }),
        { dir },
      )
    // Taken over before copies were kept: this deploy's copy becomes theirs.
    expect((await sync()).repoChanged).toEqual([])
    expect(store.get("doc-source:docs:experiments")).toEqual({ source })

    const file = path.join(dir, "experiments.md")
    await writeFile(file, source.replace("Switch beta", "Turn beta"))
    expect((await sync()).repoChanged).toEqual(["experiments"])
    await writeFile(file, source.replace("Switch beta", "Flip beta"))
    expect((await sync()).repoChanged).toEqual(["experiments"])
    const { changes } = store.get("doc-source:docs:experiments") as RepoBaseline
    expect(changes?.diff).toContain("-summary: Switch beta")
    expect(changes?.diff).toContain("+summary: Flip beta")
    expect(changes?.diff).not.toContain("Turn beta")
  })

  it("leaves the repo's copy alone in the local seed", async () => {
    const store = new Map<string, unknown>()
    const payload = fakePayload({
      docs: [{ id: 3, slug: "experiments", syncedFromRepo: false, sourceHash: null }],
      store,
    })
    await syncRepoDocs(payload, { dir, localSeed: true })
    expect(store.size).toBe(0)
  })

  it("adopts a draft an earlier deploy seeded that nobody published", async () => {
    const payload = fakePayload({
      docs: [{ id: 3, slug: "experiments", syncedFromRepo: false, sourceHash: "seeded" }],
    })
    expect((await syncRepoDocs(payload, { dir })).updated).toEqual(["experiments"])
    expect(payload.countVersions).toHaveBeenCalledOnce()
  })

  it("leaves a seeded doc an editor published as theirs", async () => {
    const payload = fakePayload({
      docs: [{ id: 3, slug: "experiments", syncedFromRepo: false, sourceHash: "seeded" }],
      published: [3],
    })
    expect((await syncRepoDocs(payload, { dir })).owned).toEqual(["experiments"])
    expect(payload.update).not.toHaveBeenCalled()
  })

  it("leaves a repo doc an editor deleted deleted", async () => {
    const payload = fakePayload({ seeded: ["experiments"] })
    expect((await syncRepoDocs(payload, { dir })).deleted).toEqual(["experiments"])
    expect(payload.create).not.toHaveBeenCalled()
  })

  it("creates it again in the local seed, which wiped every doc", async () => {
    const payload = fakePayload({ seeded: ["experiments"] })
    expect((await syncRepoDocs(payload, { dir, localSeed: true })).created).toEqual(["experiments"])
    expect(revalidateDocs).not.toHaveBeenCalled()
  })

  it("unpublishes synced docs the repo no longer has, and leaves people's", async () => {
    const payload = fakePayload({
      docs: [
        { id: 5, slug: "gone", syncedFromRepo: true, _status: "published" },
        { id: 6, slug: "gone-already", syncedFromRepo: true, _status: "draft" },
        { id: 7, slug: "theirs", syncedFromRepo: false, _status: "published" },
      ],
    })
    expect((await syncRepoDocs(payload, { dir })).unpublished).toEqual(["gone"])
    expect(payload.update).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ id: 5, data: { _status: "draft" } }),
    )
  })
})

describe("syncRepoDocs in a tree", () => {
  const section = (title: string) => `---
title: ${title}
summary: The docs on ${title.toLowerCase()}.
publishedAt: 2026-10-25
---

Intro.
`
  beforeEach(async () => {
    await writeFile(path.join(dir, "editing.md"), section("Editing"))
    await mkdir(path.join(dir, "editing", "site-settings"), { recursive: true })
    await writeFile(path.join(dir, "editing", "site-settings.md"), section("Site settings"))
    await rm(path.join(dir, "experiments.md"))
    await writeFile(path.join(dir, "editing", "site-settings", "experiments.md"), source)
    for (const [name, bytes] of [
      ["experiments-drawer.png", image],
      ["experiments-hero.png", hero],
    ] as const) {
      await writeFile(path.join(dir, "editing", "site-settings", name), bytes)
    }
  })

  const createdDocs = (payload: ReturnType<typeof fakePayload>) =>
    docWrites(payload, "create").map(({ data }) => [data.slug, data.parent])

  it("creates each doc under the one its folder names, parents first", async () => {
    const payload = fakePayload()
    expect((await syncRepoDocs(payload, { dir })).created).toEqual([
      "editing",
      "site-settings",
      "experiments",
    ])
    expect(createdDocs(payload)).toEqual([
      ["editing", null],
      ["site-settings", 1],
      ["experiments", 2],
    ])
  })

  it("hashes a doc's place in the tree, so moving its file re-files it", async () => {
    const inTree = fakePayload()
    await syncRepoDocs(inTree, { dir })
    const nested = docWrites(inTree, "create").find(({ data }) => data.slug === "experiments")!
    await rm(path.join(dir, "editing"), { recursive: true })
    await rm(path.join(dir, "editing.md"))
    await writeFile(path.join(dir, "experiments.md"), source)
    await writeFile(path.join(dir, "experiments-drawer.png"), image)
    await writeFile(path.join(dir, "experiments-hero.png"), hero)
    const atTop = fakePayload({
      docs: [
        {
          id: 9,
          slug: "experiments",
          syncedFromRepo: true,
          sourceHash: nested.data.sourceHash,
          _status: "published",
        },
      ],
    })
    expect((await syncRepoDocs(atTop, { dir })).updated).toEqual(["experiments"])
    expect(docWrites(atTop, "update")[0]!.data).toMatchObject({ parent: null })
  })

  it("files a new doc under the site's copy of its parent, even one a person took over", async () => {
    const payload = fakePayload({
      docs: [
        { id: 30, slug: "editing", syncedFromRepo: false },
        { id: 31, slug: "site-settings", syncedFromRepo: false },
      ],
    })
    await syncRepoDocs(payload, { dir })
    expect(createdDocs(payload)).toEqual([["experiments", 31]])
  })
})

describe("listDocFiles", () => {
  const doc = (title: string, order?: number) =>
    `---\ntitle: ${title}\nsummary: About ${title}.\npublishedAt: 2026-10-25\n${
      order === undefined ? "" : `order: ${order}\n`
    }---\n\nText.\n`

  it("finds a doc at the top, under no other", async () => {
    await expect(listDocFiles(dir)).resolves.toEqual([
      {
        slug: "experiments",
        parent: null,
        folder: dir,
        file: path.join(dir, "experiments.md"),
        urlPath: "experiments",
      },
    ])
  })

  it("lists each doc before the docs in its folder, siblings in their order, then by slug", async () => {
    await writeFile(path.join(dir, "home.md"), doc("Home"))
    await writeFile(path.join(dir, "writing.md"), doc("Writing", 1))
    await mkdir(path.join(dir, "writing"))
    await writeFile(path.join(dir, "writing", "media.md"), doc("Media", 2))
    await writeFile(path.join(dir, "writing", "articles.md"), doc("Articles", 1))
    await writeFile(path.join(dir, "writing", "blocks.md"), doc("Blocks"))
    const entries = await listDocFiles(dir)
    expect(entries.map((entry) => [entry.slug, entry.parent])).toEqual([
      ["writing", null],
      ["articles", "writing"],
      ["media", "writing"],
      ["blocks", "writing"],
      ["experiments", null],
      ["home", null],
    ])
    expect(entries.map((entry) => entry.urlPath)).toEqual([
      "writing",
      "writing/articles",
      "writing/media",
      "writing/blocks",
      "experiments",
      "home",
    ])
    expect(entries[1]!.folder).toBe(path.join(dir, "writing"))
  })

  it("refuses a folder with no doc beside it", async () => {
    await mkdir(path.join(dir, "drafts"))
    await writeFile(path.join(dir, "drafts", "idea.md"), source)
    await expect(listDocFiles(dir)).rejects.toThrow(
      /drafts\/ holds docs, but there's no drafts\.md/,
    )
  })

  it("refuses a home doc anywhere but the top, and docs under it", async () => {
    await mkdir(path.join(dir, "experiments"))
    await writeFile(path.join(dir, "experiments", "home.md"), source)
    await expect(listDocFiles(dir)).rejects.toThrow(/the home doc belongs at the top/)
    await rm(path.join(dir, "experiments"), { recursive: true })
    await writeFile(path.join(dir, "home.md"), source)
    await mkdir(path.join(dir, "home"))
    await writeFile(path.join(dir, "home", "idea.md"), source)
    await expect(listDocFiles(dir)).rejects.toThrow(/no docs sit under the home doc/)
  })

  it("refuses two docs with one slug", async () => {
    await writeFile(path.join(dir, "blocks.md"), doc("Blocks"))
    await mkdir(path.join(dir, "blocks"))
    await writeFile(path.join(dir, "blocks", "experiments.md"), source)
    await expect(listDocFiles(dir)).rejects.toThrow(/Two docs are called "experiments"/)
  })
})
