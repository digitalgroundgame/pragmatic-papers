import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import type { Doc } from "@/payload-types"
import { markSeeded, wasSeeded } from "@/utilities/seedOnce"
import type { Payload } from "payload"

import { ensureDocsAccount } from "./docsAccount"
import { DOCS_SLUG } from "./collection"
import { imagesIn, parseDocFile, parseFocus } from "./docFile"
import { docsEditorConfig, markdownToContent } from "./markdown"
import { mediaFilename, mediaRefsIn, type RepoDoc, unpackMedia } from "./repoDoc"
import { trackRepoChanges } from "./repoChanges"
import { DOCS_DIR, listDocFiles } from "./repoDocFiles"
import { revalidateDocs } from "./revalidateDoc"

const MIME_TYPES: Record<string, string> = {
  gif: "image/gif",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  mp4: "video/mp4",
  png: "image/png",
  svg: "image/svg+xml",
  webm: "video/webm",
  webp: "image/webp",
}

export interface SyncResult {
  /** Docs new to this site, published and synced. */
  created: string[]
  /** Synced docs whose repo copy changed, republished with it. */
  updated: string[]
  /** Synced docs that match the repo already. */
  unchanged: string[]
  /** Docs a person writes (they took a synced one over, or wrote their own), left alone. */
  owned: string[]
  /** Docs someone took over whose repo copy has changed since, shown to editors as changes. */
  repoChanged: string[]
  /** Synced docs an editor deleted, which stay deleted. */
  deleted: string[]
  /** Synced docs the repo no longer has, unpublished. */
  unpublished: string[]
}

export interface SyncOptions {
  dir?: string
  /**
   * For the local seed, which has just wiped every doc: a doc seeded here before is created
   * again rather than left deleted, and nothing is revalidated (the seed does it).
   */
  localSeed?: boolean
}

/** What the sync does with one repo doc on this site. */
export type RepoDocAction = "create" | "update" | "unchanged" | "owned" | "deleted"

export interface RepoDocState {
  /** The site's doc with this slug, draft or published. */
  existing: {
    syncedFromRepo?: boolean | null
    sourceHash?: string | null
    /** Who it's credited to; docs seeded before authors existed have none. */
    author?: unknown
    /** Its latest status. */
    _status?: "draft" | "published" | null
    /** Whether any version of it was ever published. */
    everPublished: boolean
  } | null
  /** Whether a sync created it here before (`wasSeeded`). */
  seeded: boolean
  /** The repo copy's hash (`hashRepoDoc`). */
  hash: string
  localSeed: boolean
}

/**
 * Decides what the sync does with one repo doc. Synced docs follow the repo; a person's are
 * theirs. A doc an earlier deploy seeded as a draft (it has a `sourceHash` and no author, since
 * it predates them) that no one ever published is still the repo's copy, so it becomes synced.
 * A synced doc that isn't published (the repo dropped it, then brought it back) is republished.
 */
export function planRepoDoc({ existing, seeded, hash, localSeed }: RepoDocState): RepoDocAction {
  if (!existing) return seeded && !localSeed ? "deleted" : "create"
  const synced =
    existing.syncedFromRepo ||
    (Boolean(existing.sourceHash) && !existing.author && !existing.everPublished)
  if (!synced) return "owned"
  const current =
    existing.syncedFromRepo && existing.sourceHash === hash && existing._status === "published"
  return current ? "unchanged" : "update"
}

/** The hash of a doc's file and the files it shows, so a change to either is synced. */
export const hashRepoDoc = (source: string, files: Buffer[]): string => {
  const hash = createHash("sha256").update(source)
  for (const file of files) hash.update(file)
  return hash.digest("hex")
}

/**
 * A new object for each write: Payload uses the one it's given as `req.context`, and the
 * storage plugin leaves a flag on it that skips the upload of every later file.
 */
const writeContext = () => ({ disableRevalidate: true })

/** The Media id for a doc's file, uploading it the first time this content is seen. */
async function uploadOnce(
  payload: Payload,
  file: string,
  bytes: Buffer,
  ref: { alt?: string | null; caption?: unknown },
): Promise<number | string> {
  const filename = mediaFilename(file, bytes)
  // Matched without its extension: Media converts images to WebP, so a PNG is stored as .webp,
  // and adds a number to a name already taken on disk.
  const stem = filename.slice(0, filename.length - path.extname(filename).length)
  const { docs } = await payload.find({
    collection: "media",
    depth: 0,
    limit: 1,
    overrideAccess: true,
    pagination: false,
    where: { filename: { like: stem } },
  })
  if (docs[0]) return docs[0].id

  const extension = path.extname(file).slice(1).toLowerCase()
  const media = await payload.create({
    collection: "media",
    context: writeContext(),
    overrideAccess: true,
    data: { alt: ref.alt ?? "", ...(ref.caption ? { caption: ref.caption as never } : {}) },
    file: {
      data: bytes,
      mimetype: MIME_TYPES[extension] ?? "application/octet-stream",
      name: filename,
      size: bytes.length,
    },
  })
  return media.id
}

/**
 * Gives a hero image its focal point, whether it was uploaded now or on an earlier deploy. It
 * writes straight to the database: through `payload.update`, Payload fetches the file back from
 * storage and uploads every size again. The sizes stay cropped at the middle, so a crop of a hero
 * uses `focalPosition`, not a stored square.
 */
async function setFocus(
  payload: Payload,
  id: number | string,
  focus: { focalX: number; focalY: number },
): Promise<void> {
  await payload.db.updateOne({ collection: "media", id, data: focus, returning: false })
}

/** Whether any version of the doc was ever published, even if it's been unpublished since. */
async function wasEverPublished(payload: Payload, id: number | string): Promise<boolean> {
  const { totalDocs } = await payload.countVersions({
    collection: DOCS_SLUG,
    overrideAccess: true,
    where: { and: [{ parent: { equals: id } }, { "version._status": { equals: "published" } }] },
  })
  return totalDocs > 0
}

/**
 * Makes this site's docs match the Markdown in `dir` wherever the repo writes them: creates each
 * doc the site doesn't have, published and credited to the docs account (made here the first
 * time), republishes a synced doc whose file changed, and unpublishes a synced doc the
 * repo no longer has. A doc a person writes is never touched, nor is a repo doc an editor
 * deleted (`seeded:docs:<slug>` records it was here). Run on each deploy, by the app that
 * migrates the database, and by the local seed.
 */
export async function syncRepoDocs(
  payload: Payload,
  { dir = DOCS_DIR, localSeed = false }: SyncOptions = {},
): Promise<SyncResult> {
  const result: SyncResult = {
    created: [],
    updated: [],
    unchanged: [],
    owned: [],
    repoChanged: [],
    deleted: [],
    unpublished: [],
  }
  if (!existsSync(dir)) {
    // A runtime without the folder would otherwise look like one with nothing to sync, and
    // unpublish every synced doc.
    payload.logger.warn(`No help docs to sync: ${dir} doesn't exist here`)
    return result
  }

  const entries = await listDocFiles(dir)
  const author = await ensureDocsAccount(payload)
  // Each doc by slug, so a doc is created under its folder's doc. Parents come first in
  // `entries`, so one created here is in it by the time its docs are.
  const ids = new Map<string, number | string>()
  let editorConfig: ReturnType<typeof docsEditorConfig> | undefined
  for (const { slug, parent, folder, file } of entries) {
    const { docs } = await payload.find({
      collection: DOCS_SLUG,
      depth: 0,
      draft: true,
      limit: 1,
      overrideAccess: true,
      pagination: false,
      select: { slug: true, sourceHash: true, syncedFromRepo: true, author: true, _status: true },
      where: { slug: { equals: slug } },
    })
    const found = docs[0]
    if (found) ids.set(slug, found.id)
    const everPublished =
      Boolean(found) &&
      !found!.syncedFromRepo &&
      !found!.author &&
      Boolean(found!.sourceHash) &&
      (await wasEverPublished(payload, found!.id))

    const source = await readFile(file, "utf8")
    const { meta, body } = parseDocFile(source, path.relative(dir, file))
    const refs = mediaRefsIn([
      meta.heroImage ? { $media: meta.heroImage, alt: meta.heroAlt } : [],
      imagesIn(body).map((image) => ({ $media: image.file, alt: image.alt })),
    ])
    const files = await Promise.all(refs.map((ref) => readFile(path.join(folder, ref.$media))))
    // Its place in the tree too, so moving its file moves the doc.
    const hash = hashRepoDoc(`${parent ?? ""}\n${source}`, files)

    const action = planRepoDoc({
      existing: found ? { ...found, everPublished } : null,
      seeded: found ? true : await wasSeeded(payload, DOCS_SLUG, slug),
      hash,
      localSeed,
    })
    if (action === "owned" || action === "unchanged" || action === "deleted") {
      result[action].push(slug)
      if (action === "owned" && !localSeed) {
        if ((await trackRepoChanges(payload, slug, source)) === "changed") {
          result.repoChanged.push(slug)
        }
      }
      continue
    }

    const mediaIds = new Map<string, number | string>()
    for (const [i, ref] of refs.entries()) {
      mediaIds.set(ref.$media, await uploadOnce(payload, ref.$media, files[i]!, ref))
    }
    editorConfig ??= docsEditorConfig(payload.config)
    const { heroAlt, heroFocus, heroImage, ...rest } = meta
    // Without the line, the middle, so taking it out undoes it on pictures a site already has.
    const focus = parseFocus(heroFocus ?? "50 50")
    if (heroImage && focus) await setFocus(payload, mediaIds.get(heroImage)!, focus)
    const repoDoc: RepoDoc = {
      ...rest,
      ...(heroImage ? { heroImage: { $media: heroImage, alt: heroAlt } } : {}),
      parent,
      content: markdownToContent(slug, body, editorConfig),
    }
    const data = {
      title: repoDoc.title,
      navTitle: repoDoc.navTitle ?? null,
      summary: repoDoc.summary,
      publishedAt: repoDoc.publishedAt,
      revisedAt: repoDoc.revisedAt ?? null,
      heroImage: repoDoc.heroImage ? (unpackMedia(repoDoc.heroImage, mediaIds) as number) : null,
      audience: (repoDoc.audience ?? []) as Doc["audience"],
      showTableOfContents: repoDoc.showTableOfContents ?? true,
      tour: repoDoc.tour ?? null,
      writtenBy: repoDoc.writtenBy ?? null,
      content: unpackMedia(repoDoc.content, mediaIds) as never,
      slug,
      author: author as number,
      syncedFromRepo: true,
      sourceHash: hash,
      // Under its folder's doc; at the top when there's none.
      parent: (repoDoc.parent ? (ids.get(repoDoc.parent) ?? null) : null) as number | null,
      _status: "published" as const,
    }

    if (action === "update") {
      await payload.update({
        collection: DOCS_SLUG,
        id: found!.id,
        data,
        context: writeContext(),
        overrideAccess: true,
      })
      result.updated.push(slug)
    } else {
      const { id } = await payload.create({
        collection: DOCS_SLUG,
        data,
        context: writeContext(),
        overrideAccess: true,
      })
      ids.set(slug, id)
      await markSeeded(payload, DOCS_SLUG, slug)
      result.created.push(slug)
    }
  }

  // Synced docs the repo dropped: unpublished, not deleted, so their history stays.
  const slugs = new Set(entries.map((entry) => entry.slug))
  const { docs: synced } = await payload.find({
    collection: DOCS_SLUG,
    depth: 0,
    limit: 0,
    overrideAccess: true,
    pagination: false,
    select: { slug: true, _status: true },
    where: { syncedFromRepo: { equals: true } },
  })
  for (const doc of synced) {
    if (slugs.has(doc.slug) || doc._status !== "published") continue
    await payload.update({
      collection: DOCS_SLUG,
      id: doc.id,
      data: { _status: "draft" },
      context: writeContext(),
      overrideAccess: true,
    })
    result.unpublished.push(doc.slug)
  }

  const changed = result.created.length + result.updated.length + result.unpublished.length
  if (changed && !localSeed) revalidateDocs(payload.logger, "help docs synced from the repo")
  return result
}
