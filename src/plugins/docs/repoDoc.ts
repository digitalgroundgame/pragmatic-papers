import { createHash } from "node:crypto"

import type { Role } from "@/access/roles"

/**
 * A repo doc as `syncRepoDocs` reads it from `src/docs/<area>/<section>/<slug>.md` (see
 * `docFile.ts`), with its body as rich text. Media ids differ from site to site, so wherever the
 * doc uses media it holds a `MediaRef` naming a file beside it; `syncRepoDocs` uploads it and puts
 * the id back.
 */
export interface RepoDoc {
  title: string
  /** A short name for the docs sidebar; the title when left out. */
  navTitle?: string
  summary: string
  /** `YYYY-MM-DD`. */
  publishedAt: string
  /** `YYYY-MM-DD`: when it last changed in a way readers should know about, shown beside its date. */
  revisedAt?: string
  /** A file in the doc's folder: the bell's thumbnail and the link preview's image. */
  heroImage?: MediaRef
  /** The slug of the doc it sits under (its folder's); null at the top. */
  parent: string | null
  audience?: Role[]
  /** Left out means shown. */
  showTableOfContents?: boolean
  /** The key of the guided tour the doc's Show me starts (see `TOURS`). */
  tour?: string
  /** Who wrote it, when it isn't Claude. */
  writtenBy?: string
  content: unknown
}

export interface MediaRef {
  /** A file in the doc's folder. */
  $media: string
  alt?: string | null
  caption?: unknown
}

export const isMediaRef = (value: unknown): value is MediaRef =>
  Boolean(value) && typeof (value as MediaRef).$media === "string"

/** A populated Media document, as an export at depth finds it inside rich text. */
interface MediaDoc {
  id: number | string
  filename: string
  mimeType: string
  alt?: string | null
  caption?: unknown
}

const isMediaDoc = (value: unknown): value is MediaDoc => {
  const v = value as Partial<MediaDoc> | null
  return (
    Boolean(v) &&
    typeof v === "object" &&
    v?.id != null &&
    typeof v.filename === "string" &&
    typeof v.mimeType === "string"
  )
}

/** Copies `value`, replacing each node `replace` returns something for. */
const mapTree = (value: unknown, replace: (node: unknown) => unknown): unknown => {
  const replaced = replace(value)
  if (replaced !== undefined) return replaced
  if (Array.isArray(value)) return value.map((item) => mapTree(item, replace))
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapTree(item, replace)]),
    )
  }
  return value
}

/**
 * The name a loaded file is uploaded under, so the next load finds it instead of uploading
 * again. Repo files already start with their doc's slug.
 */
export const mediaFilename = (file: string, bytes: Buffer): string =>
  `docs-${createHash("sha256").update(bytes).digest("hex").slice(0, 8)}-${file}`

/** `name` without `prefix` and the content hash after it, or null when it doesn't start that way. */
function withoutHash(name: string, prefix: string): string | null {
  if (!name.startsWith(prefix)) return null
  const rest = name.slice(prefix.length)
  return /^[0-9a-f]{8}-/.test(rest) ? rest.slice(9) : null
}

/**
 * A file's name in the repo, beside `<slug>.md`: its Media filename without what
 * `mediaFilename` added, starting with the slug so docs sharing a folder don't collide.
 */
export const repoFilename = (slug: string, filename: string): string => {
  const file = withoutHash(filename, `docs-${slug}-`) ?? withoutHash(filename, "docs-") ?? filename
  return file.startsWith(`${slug}-`) ? file : `${slug}-${file}`
}

/**
 * For an export: swaps each populated Media document in `content` for a `MediaRef`, and
 * returns the documents so their files can be copied beside the doc. `names` overrides the
 * file name for a Media id.
 */
export const packMedia = (
  slug: string,
  content: unknown,
  names: Map<number | string, string> = new Map(),
): { content: unknown; media: Map<string, MediaDoc> } => {
  const media = new Map<string, MediaDoc>()
  const packed = mapTree(content, (node) => {
    if (!isMediaDoc(node)) return undefined
    const file = names.get(node.id) ?? repoFilename(slug, node.filename)
    media.set(file, node)
    const ref: MediaRef = { $media: file, alt: node.alt ?? null }
    if (node.caption) ref.caption = node.caption
    return ref
  })
  return { content: packed, media }
}

/** Every `MediaRef` in `content`, once per file. */
export const mediaRefsIn = (content: unknown): MediaRef[] => {
  const refs = new Map<string, MediaRef>()
  mapTree(content, (node) => {
    if (!isMediaRef(node)) return undefined
    if (!refs.has(node.$media)) refs.set(node.$media, node)
    return node
  })
  return [...refs.values()]
}

/** For a load: swaps each `MediaRef` for the id of the Media its file was uploaded as. */
export const unpackMedia = (content: unknown, ids: Map<string, number | string>): unknown =>
  mapTree(content, (node) => {
    if (!isMediaRef(node)) return undefined
    const id = ids.get(node.$media)
    if (id === undefined) throw new Error(`No media uploaded for ${node.$media}`)
    return id
  })
