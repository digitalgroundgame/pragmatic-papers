import type { Article, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle } from "./articles"
import { createLoremIpsumContent, createRichTextFromString } from "./richtext"

export const WORKFLOW_SLUGS = {
  draft: "workflow-a-writers-first-draft",
  sharedDraft: "workflow-a-draft-two-writers-share",
  editsPending: "workflow-published-with-edits-in-draft",
  scheduled: "workflow-scheduled-for-next-week",
  unpublished: "workflow-taken-down-by-an-editor",
  trashed: "workflow-moved-to-the-trash",
  suggested: "workflow-has-a-suggestion",
  suggestionAnswered: "workflow-ready-for-another-look",
} as const

const WEEK = 7 * 24 * 60 * 60 * 1000

interface WorkflowPeople {
  writer: User
  coWriter: User
  editor: User
}

/** Queues the publish the admin's Schedule Publish button would. */
function scheduleArticle(payload: Payload, article: Article, user: User, at: Date) {
  return payload.jobs.queue({
    task: "schedulePublish",
    waitUntil: at,
    input: {
      type: "publish",
      doc: { relationTo: "articles", value: article.id },
      user: { relationTo: "users", value: user.id },
    },
  })
}

/**
 * One article in each state the Publishing doc describes, so each role's view of the article
 * list, and what each may do to an article in that state, can be checked by signing in.
 */
export async function createWorkflowArticles(
  payload: Payload,
  { writer, coWriter, editor }: WorkflowPeople,
  context: Record<string, unknown> = {},
): Promise<void> {
  const fullContext = { skipPopulateVolume: true, ...context }
  const draft = (title: string, slug: string, authors: number[]) =>
    payload.create({
      collection: "articles",
      draft: true,
      context: fullContext,
      data: {
        title,
        slug,
        authors,
        content: createLoremIpsumContent(3),
        _status: "draft",
      },
    })
  const published = (title: string, slug: string) =>
    createArticle(
      payload,
      { title, slug, authors: [writer.id], content: createLoremIpsumContent(3) },
      context,
    )

  await draft("A writer's first draft", WORKFLOW_SLUGS.draft, [writer.id])
  await draft("A draft two writers share", WORKFLOW_SLUGS.sharedDraft, [writer.id, coWriter.id])

  const edited = await published("Published, with edits in draft", WORKFLOW_SLUGS.editsPending)
  await payload.update({
    collection: "articles",
    id: edited.id,
    draft: true,
    context: fullContext,
    data: { content: createRichTextFromString("A rewrite not yet published.") },
  })

  const scheduled = await draft("Scheduled for next week", WORKFLOW_SLUGS.scheduled, [writer.id])
  await scheduleArticle(payload, scheduled, writer, new Date(Date.now() + WEEK))

  const unpublished = await published("Taken down by an editor", WORKFLOW_SLUGS.unpublished)
  await payload.update({
    collection: "articles",
    id: unpublished.id,
    context: fullContext,
    data: { _status: "draft" },
  })

  const trashed = await published("Moved to the trash", WORKFLOW_SLUGS.trashed)
  await payload.update({
    collection: "articles",
    id: trashed.id,
    context: fullContext,
    data: { deletedAt: new Date().toISOString() },
  })

  const suggested = await published("Has a suggestion", WORKFLOW_SLUGS.suggested)
  await payload.create({
    collection: "suggestions",
    context,
    user: editor,
    data: {
      article: suggested.id,
      reasons: ["hero", "title"],
      note: "The headline doesn't say what the piece argues.",
      status: "open",
    },
  })

  // Two rounds on one request, after another that was fixed.
  const answered = await published("Ready for another look", WORKFLOW_SLUGS.suggestionAnswered)
  const suggestion = (reasons: ("hero" | "copy-edit")[]) =>
    payload.create({
      collection: "suggestions",
      context,
      user: editor,
      data: { article: answered.id, reasons, status: "open", waitingOn: "writers" },
    })
  const hero = await suggestion(["hero"])
  await payload.update({
    collection: "suggestions",
    id: hero.id,
    context,
    user: editor,
    data: { status: "fixed" },
  })
  const copyEdit = await suggestion(["copy-edit"])
  const HOUR = 60 * 60 * 1000
  const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * HOUR).toISOString()
  const said = [
    { kind: "ready" as const, body: "Fixed the typos.", by: writer.id, at: at(3) },
    { kind: "not-yet" as const, body: "The middle still drags.", by: editor.id, at: at(2) },
    { kind: "ready" as const, body: "Cut two paragraphs from it.", by: writer.id, at: at(1) },
  ]
  for (const round of said.keys()) {
    const { by, kind } = said[round]!
    await payload.update({
      collection: "suggestions",
      id: copyEdit.id,
      context,
      user: by === writer.id ? writer : editor,
      data: {
        messages: said.slice(0, round + 1),
        waitingOn: kind === "ready" ? "editor" : "writers",
      },
    })
  }
}

export async function createCommentThread(
  payload: Payload,
  { articleId, reader, writer }: { articleId: number; reader: User; writer: User },
  context: Record<string, unknown> = {},
): Promise<void> {
  const post = (author: User, body: string, parent?: number) =>
    payload.create({
      collection: "comments",
      context,
      overrideAccess: true,
      data: {
        body,
        target: articleId,
        author: author.id,
        parent,
        depth: parent ? 1 : 0,
        status: "published",
      },
    })
  const top = await post(
    reader,
    "Footnote 3 changed how I read the whole argument. Is there more on it?",
  )
  await post(
    writer,
    "There is: the second source in that note goes much further. Worth the read.",
    top.id,
  )
  await post(reader, "Thanks, reading it now.", top.id)
}
