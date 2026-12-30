import type { Access } from "payload"

import { isEditor } from "@/access/roles"
import { hasBearer } from "@/utilities/hasBearer"

/**
 * Editors, and the card art repository's publish script with `CARDS_PUBLISH_KEY`. The key signs
 * nobody in, so it opens nothing but the rules that use this. An account whose key signs it in
 * wouldn't do: it would share its ID with a user, and rules compare IDs to say who is whose.
 */
export const editorOrPublisher: Access = ({ req }) =>
  isEditor(req.user) || hasBearer(req, process.env.CARDS_PUBLISH_KEY)

/**
 * A piece that isn't out yet is theirs alone, its picture included. Not a pin: an achievement
 * shows its own wherever it's listed.
 */
export const readPieces: Access = async (args) =>
  (await editorOrPublisher(args)) || {
    or: [{ availability: { not_equals: "unreleased" } }, { kind: { equals: "pin" } }],
  }
