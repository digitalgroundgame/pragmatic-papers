import type { Article, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle } from "./articles"
import { createLoremIpsumContent, createRichTextFromString } from "./richtext"

/** The articles that show each step of publishing, by the state they're left in. */
export const WORKFLOW_SLUGS = {
  draft: "workflow-a-writers-first-draft",
  sharedDraft: "workflow-a-draft-two-writers-share",
  editsPending: "workflow-published-with-edits-in-draft",
  scheduled: "workflow-scheduled-for-next-week",
  unpublished: "workflow-taken-down-by-an-editor",
  trashed: "workflow-moved-to-the-trash",
} as const

const WEEK = 7 * 24 * 60 * 60 * 1000

interface WorkflowPeople {
  /** The writer every state belongs to (`writer1@example.com`). */
  writer: User
  /** A second writer, credited on the shared draft (`writer2@example.com`). */
  coWriter: User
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
  { writer, coWriter }: WorkflowPeople,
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
}

/**
 * A short thread under a published article: a reader's comment, a reply from the article's
 * writer (marked as theirs) and the reader's answer.
 */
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
