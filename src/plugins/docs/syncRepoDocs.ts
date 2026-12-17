import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { readFile } from "node:fs/promises"
import path from "node:path"
import type { Doc } from "@/payload-types"
import { markSeeded, wasSeeded } from "@/utilities/seedOnce"
import type { Payload } from "payload"

import { ensureClaudeAccount } from "./claude"
import { DOCS_SLUG } from "./collection"
import { imagesIn, parseDocFile } from "./docFile"
import { docsEditorConfig, markdownToContent } from "./markdown"
import { mediaFilename, mediaRefsIn, type RepoDoc, unpackMedia } from "./repoDoc"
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
  /** Docs new to this site, published as Claude's. */
  created: string[]
  /** Claude's docs whose repo copy changed, republished with it. */
  updated: string[]
  /** Claude's docs that match the repo already. */
  unchanged: string[]
  /** Docs a person writes (they took Claude's over, or wrote their own), left alone. */
  owned: string[]
  /** Claude's docs an editor deleted, which stay deleted. */
  deleted: string[]
  /** Claude's docs the repo no longer has, unpublished. */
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
    writtenByClaude?: boolean | null
    sourceHash?: string | null
    /** Whether readers have ever been shown it (the main document's status). */
    everPublished: boolean
  } | null
  /** Whether a sync created it here before (`wasSeeded`). */
  seeded: boolean
  /** The repo copy's hash (`hashRepoDoc`). */
  hash: string
  localSeed: boolean
}

/**
 * Decides what the sync does with one repo doc. Claude's docs follow the repo; a person's are
 * theirs. A doc an earlier deploy seeded as a draft (it has a `sourceHash`) that no one ever
 * published is still the repo's copy, so it becomes Claude's.
 */
export function planRepoDoc({ existing, seeded, hash, localSeed }: RepoDocState): RepoDocAction {
  if (!existing) return seeded && !localSeed ? "deleted" : "create"
  const claudes =
    existing.writtenByClaude || (Boolean(existing.sourceHash) && !existing.everPublished)
  if (!claudes) return "owned"
  return existing.writtenByClaude && existing.sourceHash === hash ? "unchanged" : "update"
}

/** The hash of a doc's file and the files it shows, so a change to either is synced. */
export const hashRepoDoc = (source: string, files: Buffer[]): string => {
  const hash = createHash("sha256").update(source)
  for (const file of files) hash.update(file)
  return hash.digest("hex")
}

const context = { disableRevalidate: true }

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
    context,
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

/** Whether readers have been shown the doc: the main document is published once it ever was. */
async function isPublished(payload: Payload, id: number | string): Promise<boolean> {
  const doc = await payload.findByID({
    collection: DOCS_SLUG,
    id,
    depth: 0,
    draft: false,
    overrideAccess: true,
    select: { _status: true },
  })
  return doc._status === "published"
}

/**
 * Makes this site's docs match the Markdown in `dir` wherever Claude writes them: creates each
 * doc the site doesn't have, published and credited to Claude's account (made here the first
 * time), republishes one of Claude's whose file changed, and unpublishes one of Claude's the
 * repo no longer has. A doc a person writes is never touched, nor is a doc of Claude's an editor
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
    deleted: [],
    unpublished: [],
  }
  if (!existsSync(dir)) {
    // A runtime without the folder would otherwise look like one with nothing to sync, and
    // unpublish every doc of Claude's.
    payload.logger.warn(`No help docs to sync: ${dir} doesn't exist here`)
    return result
  }

  const entries = await listDocFiles(dir)
  const author = await ensureClaudeAccount(payload)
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
      select: { slug: true, sourceHash: true, writtenByClaude: true },
      where: { slug: { equals: slug } },
    })
    const found = docs[0]
    if (found) ids.set(slug, found.id)
    const everPublished =
      Boolean(found) &&
      !found!.writtenByClaude &&
      Boolean(found!.sourceHash) &&
      (await isPublished(payload, found!.id))

    const source = await readFile(file, "utf8")
    const { meta, body } = parseDocFile(source, path.relative(dir, file))
    const refs = mediaRefsIn([
      meta.heroImage ? { $media: meta.heroImage, alt: meta.heroAlt } : [],
      imagesIn(body).map((image) => ({ $media: image.file, alt: image.alt })),
    ])
    const files = await Promise.all(refs.map((ref) => readFile(path.join(folder, ref.$media))))
    const hash = hashRepoDoc(source, files)

    const action = planRepoDoc({
      existing: found ? { ...found, everPublished } : null,
      seeded: found ? true : await wasSeeded(payload, DOCS_SLUG, slug),
      hash,
      localSeed,
    })
    if (action === "owned" || action === "unchanged" || action === "deleted") {
      result[action].push(slug)
      continue
    }

    const mediaIds = new Map<string, number | string>()
    for (const [i, ref] of refs.entries()) {
      mediaIds.set(ref.$media, await uploadOnce(payload, ref.$media, files[i]!, ref))
    }
    editorConfig ??= docsEditorConfig(payload.config)
    const { heroAlt, heroImage, ...rest } = meta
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
      content: unpackMedia(repoDoc.content, mediaIds) as never,
      slug,
      author: author as number,
      writtenByClaude: true,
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
        context,
        overrideAccess: true,
      })
      result.updated.push(slug)
    } else {
      const { id } = await payload.create({
        collection: DOCS_SLUG,
        data,
        context,
        overrideAccess: true,
      })
      ids.set(slug, id)
      await markSeeded(payload, DOCS_SLUG, slug)
      result.created.push(slug)
    }
  }

  // Claude's docs the repo dropped: unpublished, not deleted, so their history stays.
  const slugs = new Set(entries.map((entry) => entry.slug))
  const { docs: claudes } = await payload.find({
    collection: DOCS_SLUG,
    depth: 0,
    limit: 0,
    overrideAccess: true,
    pagination: false,
    select: { slug: true, _status: true },
    where: { writtenByClaude: { equals: true } },
  })
  for (const doc of claudes) {
    if (slugs.has(doc.slug) || doc._status !== "published") continue
    await payload.update({
      collection: DOCS_SLUG,
      id: doc.id,
      data: { _status: "draft" },
      context,
      overrideAccess: true,
    })
    result.unpublished.push(doc.slug)
  }

  const changed = result.created.length + result.updated.length + result.unpublished.length
  if (changed && !localSeed) revalidateDocs(payload.logger, "help docs synced from the repo")
  return result
}
