import type { Media, User } from "@/payload-types"
import type { Payload } from "payload"

import { createArticle, validateWriters } from "../articles"
import { createBannerBlock } from "../features/banners"
import { createCodeBlock } from "../features/code-blocks"
import { createMathInlineBlock } from "../features/math-blocks"
import { createHeadingNode, createParagraph, createRichText, createTextNode } from "../richtext"

export const TECHNICAL_NOTE_SLUG = "how-we-weight-the-poll-average"

const TITLE = "How We Weight the Poll Average"

/**
 * A methods note: a warning banner, inline math in the prose, and code in two languages,
 * the way a data desk explains its numbers.
 */
export async function createTechnicalNoteExample(
  payload: Payload,
  writers: User[],
  mediaDocs: Media[],
  topics: number[] = [],
  context?: Record<string, unknown>,
): Promise<number> {
  validateWriters(writers)
  const hero = mediaDocs[3 % mediaDocs.length]?.id

  const article = await createArticle(
    payload,
    {
      title: TITLE,
      slug: TECHNICAL_NOTE_SLUG,
      authors: writers.slice(0, 2).map((writer) => writer.id),
      topics,
      heroImage: hero,
      meta: {
        title: TITLE,
        description:
          "Recency, sample size and pollster history: the three weights behind our average, with the code that applies them.",
        image: hero,
      },
      content: createRichText([
        createBannerBlock(
          "warning",
          "Methods change: from this month, polls older than 30 days no longer count toward the average.",
        ),
        createParagraph(
          "Each poll in the average carries a weight, and the average is the weighted mean of their margins. Three things set a poll's weight: how recent it is, how many people it reached, and how its pollster has done before.",
        ),
        createHeadingNode("The formula", "h2"),
        createParagraph([
          createTextNode("A poll taken "),
          createMathInlineBlock("d"),
          createTextNode(" days ago with "),
          createMathInlineBlock("n"),
          createTextNode(" respondents gets the weight "),
          createMathInlineBlock("w = e^{-d/14} \\cdot \\sqrt{n} \\cdot r"),
          createTextNode(", where "),
          createMathInlineBlock("r"),
          createTextNode(" is the pollster's rating between 0 and 1."),
        ]),
        createHeadingNode("The code", "h2"),
        createCodeBlock(
          "typescript",
          [
            "interface Poll {",
            "  margin: number",
            "  ageDays: number",
            "  sampleSize: number",
            "  rating: number",
            "}",
            "",
            "const weight = (poll: Poll) =>",
            "  Math.exp(-poll.ageDays / 14) * Math.sqrt(poll.sampleSize) * poll.rating",
            "",
            "export function average(polls: Poll[]): number {",
            "  const recent = polls.filter((poll) => poll.ageDays <= 30)",
            "  const total = recent.reduce((sum, poll) => sum + weight(poll), 0)",
            "  return recent.reduce((sum, poll) => sum + weight(poll) * poll.margin, 0) / total",
            "}",
          ].join("\n"),
        ),
        createParagraph("The chart colours each poll by its weight:"),
        createCodeBlock("css", ".poll-dot {\n  opacity: calc(0.3 + 0.7 * var(--weight));\n}"),
      ]),
    },
    context,
  )

  return article.id
}
