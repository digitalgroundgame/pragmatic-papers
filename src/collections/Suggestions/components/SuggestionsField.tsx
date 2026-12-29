import type { UIFieldServerProps } from "payload"

import { PROFILE_IMAGE_SELECT } from "@/collections/Users/avatar"
import type { User } from "@/payload-types"

import { canManageSuggestions, worksOnArticle } from "../access"
import { SUGGESTION_PERSON_FIELDS, suggestionPerson } from "../people"
import { SUGGESTIONS_SLUG } from "../reasons"
import { suggestionView } from "../view"
import { SuggestionsPanel } from "./SuggestionsPanel"

/** In an article's sidebar, for its writers and editors: its suggestions, and the form to raise one. */
export async function SuggestionsField({
  id,
  data,
  req,
}: UIFieldServerProps): Promise<React.ReactNode> {
  // Trashing closes the suggestion, and `worksOnArticle` can't find a trashed article.
  if (id === undefined || data?.deletedAt) return null
  const canManage = await canManageSuggestions({ req })
  if (!canManage && !(await worksOnArticle(id, { req }))) return null
  const viewer = await req.payload.findByID({
    collection: "users",
    id: (req.user as User).id,
    select: SUGGESTION_PERSON_FIELDS,
    populate: { media: PROFILE_IMAGE_SELECT },
    depth: 1,
    overrideAccess: true,
    req,
  })
  const { docs } = await req.payload.find({
    collection: SUGGESTIONS_SLUG,
    where: { article: { equals: id } },
    sort: ["status", "-createdAt"],
    select: { article: false },
    populate: { users: SUGGESTION_PERSON_FIELDS, media: PROFILE_IMAGE_SELECT },
    // The people, then their pictures.
    depth: 2,
    limit: 50,
    pagination: false,
    // Checked above against the latest version, which the read rule can't see.
    overrideAccess: true,
    req,
  })
  return (
    <SuggestionsPanel
      canManage={canManage}
      viewer={suggestionPerson(viewer)}
      articleId={id}
      initialSuggestions={docs.map(suggestionView)}
    />
  )
}
