import type { Payload, RequiredDataFromCollectionSlug } from "payload"

import {
  createHeadingNode,
  createListItemNode,
  createListNode,
  createParagraph,
  createRichText,
  createTextNode,
  type SerializedLexicalNode,
  TextFormat,
} from "@/utilities/lexical"
import { type DataUse, declaredPrivacy, type DeclaredPrivacy } from "@/utilities/privacy"
import { isPluginOn } from "@/utilities/registerPlugin"

const TITLE = "Privacy Policy"
const DESCRIPTION =
  "What The Pragmatic Papers collects about you, why, and what you can do about it."

/** What no plugin declares, for the editor who finishes the page. */
const TO_WRITE =
  "[Write this before publishing, and delete this note. Cover: Google Analytics, the newsletter, Sentry's error reports, Cloudflare, embedded posts and videos, and how to contact us about your data.]"

const bold = (text: string) => createTextNode(text, TextFormat.Bold)

const dataUse = ({ data, purpose, stored, kept, control }: DataUse): SerializedLexicalNode[] => [
  createParagraph([bold(data)]),
  createParagraph(purpose),
  createListNode([
    createListItemNode([bold("Where: "), createTextNode(stored)]),
    createListItemNode([bold("How long: "), createTextNode(kept)]),
    createListItemNode([bold("Your choices: "), createTextNode(control)]),
  ]),
]

/** A section per plugin that collects something about `who`, under its own heading. */
const sections = (declared: DeclaredPrivacy[], who: "readers" | "staff"): SerializedLexicalNode[] =>
  declared.flatMap(({ name, privacy }) => {
    const uses = privacy[who] ?? []
    return uses.length
      ? [createHeadingNode(privacy.title ?? name, "h3"), ...uses.flatMap(dataUse)]
      : []
  })

const under = (heading: string, body: SerializedLexicalNode[]): SerializedLexicalNode[] =>
  body.length ? [createHeadingNode(heading, "h2"), ...body] : []

/** The policy's text, from what each plugin declares. */
export function privacyPolicyBody(declared: DeclaredPrivacy[]): SerializedLexicalNode[] {
  const storage = declared.flatMap(({ privacy }) => privacy.storage ?? [])
  return [
    ...under("What we collect", sections(declared, "readers")),
    ...under(
      "What we keep in your browser",
      storage.length
        ? [
            createListNode(
              storage.map(({ name, purpose, lasts }) =>
                createListItemNode([
                  createTextNode(name, TextFormat.Code),
                  createTextNode(`: ${purpose} Lasts: ${lasts.toLowerCase()}.`),
                ]),
              ),
            ),
          ]
        : [],
    ),
    ...under("If you work on The Pragmatic Papers", sections(declared, "staff")),
    ...under("The rest of the site", [createParagraph(TO_WRITE)]),
  ]
}

/**
 * The privacy policy's first draft, for an editor to finish and publish: what the plugins
 * switched on here declare. A deploy creates it once, so a plugin switched on or changed later
 * doesn't change it.
 */
export async function privacyPolicyPage(
  payload: Payload,
): Promise<RequiredDataFromCollectionSlug<"pages">> {
  const declared = declaredPrivacy(payload.config)
  const on = await Promise.all(declared.map(({ enabled }) => isPluginOn(enabled, payload)))
  return {
    title: TITLE,
    slug: "privacy-policy",
    generateSlug: false,
    hero: {
      type: "pageHero",
      richText: createRichText([createHeadingNode(TITLE, "h1"), createParagraph(DESCRIPTION)]),
      links: [],
      media: null,
    },
    layout: [
      {
        blockType: "content",
        columns: [
          {
            size: "full",
            richText: createRichText(privacyPolicyBody(declared.filter((_, i) => on[i]))),
          },
        ],
      },
    ],
    meta: { title: `${TITLE} | The Pragmatic Papers`, description: DESCRIPTION, image: null },
  }
}
