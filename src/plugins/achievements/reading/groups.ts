import type { Payload, PayloadRequest } from "payload"

import { relationshipId } from "@/utilities/relationships"
import { docPath } from "@/utilities/routes"

import type { GroupProgress, ReadingGroups } from "./types"

/** A published group, with its articles' IDs in order. */
export interface Group extends Omit<GroupProgress, "articles" | "read" | "next"> {
  members: string[]
}

/** The published groups (volumes) that have articles, newest first. */
export async function publishedGroups(
  payload: Payload,
  groups: ReadingGroups | undefined,
  req?: Partial<PayloadRequest>,
): Promise<Group[] | null> {
  if (!groups) return null
  const { slug, field, numberField } = groups
  const { docs } = await payload.find({
    collection: slug,
    where: { _status: { equals: "published" } },
    select: {
      title: true,
      slug: true,
      [field]: true,
      ...(numberField && { [numberField]: true }),
    } as never,
    sort: "-publishedAt",
    depth: 0,
    pagination: false,
    overrideAccess: true,
    req,
  })
  return (docs as unknown as Record<string, unknown>[]).flatMap((doc) => {
    const members = Array.isArray(doc[field])
      ? doc[field].map((member) => relationshipId(member as never)).filter((id) => id !== null)
      : []
    if (members.length === 0) return []
    const number = numberField ? doc[numberField] : null
    return [
      {
        title: String(doc.title ?? ""),
        href: docPath(slug, String(doc.slug)),
        number: typeof number === "number" ? number : null,
        members: members.map(String),
      },
    ]
  })
}
