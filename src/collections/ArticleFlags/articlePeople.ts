import type { PayloadRequest } from "payload"

import { relationshipId } from "@/utilities/relationships"

/**
 * An article's title, and who works on it: its authors and whoever created it. Read from the
 * latest version, because someone credited in a draft isn't on the article's own row yet.
 */
export async function articlePeople(
  id: number | string,
  req: PayloadRequest,
): Promise<{ title: string; people: number[] }> {
  const article = await req.payload.findByID({
    collection: "articles",
    id,
    draft: true,
    depth: 0,
    select: { title: true, authors: true, createdBy: true },
    overrideAccess: true,
    req,
  })
  const people = [article.createdBy, ...(article.authors ?? [])]
    .map((person) => relationshipId(person))
    .filter((person) => person !== null)
  return { title: article.title, people: [...new Set(people)] }
}
