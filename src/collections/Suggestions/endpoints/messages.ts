import { APIError, type Endpoint } from "payload"

import type { Suggestion } from "@/payload-types"
import { relationshipId } from "@/utilities/relationships"

import { canManageSuggestions, worksOnArticle } from "../access"
import { SUGGESTIONS_SLUG, type SuggestionMessageKind } from "../reasons"

const refuse = (message: string, status: number): APIError =>
  new APIError(message, status, null, true)

/**
 * What the next message says, given whose it is. A suggestion passes between its article's writers
 * and an editor, so each side waits for the other before speaking again.
 */
function nextKind(
  suggestion: Suggestion,
  fromEditor: boolean,
  body: string,
): SuggestionMessageKind {
  const last = suggestion.messages?.at(-1)?.kind
  if (!fromEditor) {
    if (last === "ready" && suggestion.waitingOn === "editor") {
      throw refuse("Someone already said this is ready. Reload the page to see.", 409)
    }
    return "ready"
  }
  if (suggestion.waitingOn !== "editor") {
    throw refuse("This is waiting on the article's writers. Reload the page to see.", 409)
  }
  if (!body) throw refuse("Say what it still needs.", 400)
  return last === "ready" ? "not-yet" : "reply"
}

/**
 * `POST /api/suggestions/:id/messages`: one of the article's writers says it's ready for
 * another look, or an editor says what it still needs. An endpoint because writers can't update
 * suggestions otherwise.
 */
export const messagesEndpoint: Endpoint = {
  path: "/:id/messages",
  method: "post",
  handler: async (req) => {
    const suggestion = await req.payload.findByID({
      collection: SUGGESTIONS_SLUG,
      id: String(req.routeParams?.id),
      depth: 0,
      disableErrors: true,
      overrideAccess: true,
      req,
    })
    const article = relationshipId(suggestion?.article)
    const fromEditor = await canManageSuggestions({ req })
    if (
      !suggestion ||
      article === null ||
      !(fromEditor || (await worksOnArticle(article, { req })))
    ) {
      throw refuse("You can only answer a suggestion on your own article.", 403)
    }
    if (suggestion.status !== "open") {
      throw refuse("This suggestion is already closed. Reload the page.", 409)
    }

    const sent = (await req.json?.().catch(() => null)) as { body?: unknown } | null
    const body = typeof sent?.body === "string" ? sent.body.trim() : ""
    const doc = await req.payload.update({
      collection: SUGGESTIONS_SLUG,
      id: suggestion.id,
      data: {
        messages: [
          ...(suggestion.messages ?? []),
          {
            kind: nextKind(suggestion, fromEditor, body),
            body: body || null,
            by: req.user?.id as number,
            at: new Date().toISOString(),
          },
        ],
        waitingOn: fromEditor ? "writers" : "editor",
      },
      depth: 0,
      overrideAccess: true,
      req,
    })
    return Response.json({ doc })
  },
}
