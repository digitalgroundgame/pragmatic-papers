import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle, validateWriters } from "../articles"
import { createFootnoteInlineBlock } from "../features/footnotes"
import { createMathDisplayBlock, createMathInlineBlock } from "../features/math-blocks"
import { fetchFileByURL } from "../media"
import {
  createHeadingNode,
  createListItemNode,
  createListNode,
  createParagraph,
  createQuoteNode,
  createRichText,
  createRichTextFromParagraphs,
  createTextNode,
} from "../richtext"

export const LONG_FORM_SLUG = "how-a-judicial-nomination-reaches-the-floor"

const TITLE = "How a Judicial Nomination Reaches the Floor"

const CLOTURE_QUOTE =
  "We, the undersigned Senators, in accordance with the provisions of Rule XXII of the Standing Rules of the Senate, hereby move to bring to a close debate upon the nomination."

/**
 * A long explainer the way the site publishes one: a table of contents, footnotes with a
 * Sources list (one pointing at another article on the site), inline and display math, four
 * credited writers (the byline's collapsed state) and, given a narrator, a narration. The
 * body is placeholder civics, written for the seed.
 */
export async function createLongFormExample(
  payload: Payload,
  writers: User[],
  mediaDocs: Media[],
  options: {
    topics?: number[]
    narrator?: User
    /** An article for one footnote to cite, as an editor links a related piece. */
    citedArticleId?: number
  } = {},
  context?: Record<string, unknown>,
): Promise<number> {
  validateWriters(writers)
  const { topics = [], narrator, citedArticleId } = options

  const narration = narrator
    ? await payload.create({
        collection: "media",
        data: {
          narrator: narrator.id,
          caption: createRichTextFromParagraphs([CLOTURE_QUOTE]),
        },
        file: await fetchFileByURL(
          "https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8d/Discurso_de_Kennedy.ogg/Discurso_de_Kennedy.ogg.mp3",
          { placeholder: true },
        ),
      })
    : undefined

  const hero = mediaDocs[1 % mediaDocs.length]?.id

  const article = await createArticle(
    payload,
    {
      title: TITLE,
      slug: LONG_FORM_SLUG,
      showTableOfContents: true,
      authors: writers.slice(0, 4).map((writer) => writer.id),
      topics,
      heroImage: hero,
      ...(narration && { narration: narration.id }),
      meta: {
        title: TITLE,
        description:
          "From the White House to a confirmation vote: the committee, the blue slip, cloture and the arithmetic of a fifty-fifty Senate.",
        image: hero,
      },
      content: createRichText([
        createParagraph(
          "A nomination to the federal bench passes through four rooms before a judge takes the oath: the White House counsel's office, the Judiciary Committee, the cloakrooms where floor time is traded, and the chamber itself. Each room has its own clock, and most nominations that fail run out of time in one of them rather than losing a vote.",
        ),

        createHeadingNode("Before the committee", "h2"),
        createParagraph([
          createTextNode(
            "The White House picks a nominee after consulting the home-state senators, whose support has long been a condition of a hearing for district court seats",
          ),
          createFootnoteInlineBlock(
            "The committee's chair decides whether a missing blue slip blocks a hearing; chairs of both parties have changed the practice for circuit nominees.",
            {
              type: "custom",
              url: "https://www.judiciary.senate.gov/nominations",
              label: "Senate Judiciary Committee: Nominations",
              newTab: true,
            },
          ),
          createTextNode("."),
        ]),
        createHeadingNode("The blue slip", "h3"),
        createParagraph(
          "Each home-state senator receives a blue form. Returning it signals consent to a hearing; holding it back is the quietest veto in the building.",
        ),

        createHeadingNode("In committee", "h2"),
        createParagraph(
          "A hearing, written questions, and then a markup where the committee votes to report the nominee. A tie in committee leaves the nomination where it is unless the full Senate votes to discharge it.",
        ),
        createListNode(
          [
            createListItemNode("Hearing: the nominee testifies and answers questions."),
            createListItemNode("Questions for the record: written follow-ups, due in a week."),
            createListItemNode("Markup: the committee votes to report the nomination."),
          ],
          "number",
        ),

        createHeadingNode("On the floor", "h2"),
        createParagraph([
          createTextNode(
            "Leadership files cloture to end debate. The motion ripens after an intervening day, and invoking it on a nomination takes a simple majority of those voting",
          ),
          createFootnoteInlineBlock(
            "The threshold for nominations dropped from three-fifths of the Senate to a majority of those voting in 2013 and 2017.",
          ),
          createTextNode("."),
        ]),
        createQuoteNode(CLOTURE_QUOTE),
        createHeadingNode("The arithmetic of a tie", "h3"),
        createParagraph([
          createTextNode("With "),
          createMathInlineBlock("n"),
          createTextNode(
            " senators present and voting, a nomination is confirmed when the yeas exceed half of them, with the Vice President breaking a tie:",
          ),
        ]),
        createMathDisplayBlock(
          "\\text{confirmed} \\iff y > \\frac{n}{2} \\;\\lor\\; \\left(y = \\frac{n}{2} \\land \\text{VP votes yea}\\right)",
        ),
        createParagraph([
          createTextNode("So with every senator present, "),
          createMathInlineBlock("y \\geq 51"),
          createTextNode(" confirms outright and "),
          createMathInlineBlock("y = 50"),
          createTextNode(" needs the Vice President."),
          ...(citedArticleId
            ? [
                createFootnoteInlineBlock(
                  "How the vote counts in a closely divided chamber are tracked is in an earlier piece.",
                  {
                    type: "reference",
                    reference: { relationTo: "articles", value: citedArticleId },
                    label: "An earlier piece",
                    newTab: false,
                  },
                ),
              ]
            : []),
        ]),

        createHeadingNode("After confirmation", "h2"),
        createParagraph(
          "The Senate notifies the President, who signs the commission. The judge takes two oaths, constitutional and judicial, often on the same afternoon.",
        ),
      ]),
    },
    context,
  )

  return article.id
}
