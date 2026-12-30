import { type Block } from "payload"

import { blockImages } from "@/blocks/blockImages"

import { displayMathJSX, inlineMathJSX } from "./markdown"

export const InlineMathBlock: Block = {
  slug: "inlineMathBlock",
  jsx: inlineMathJSX,
  interfaceName: "InlineMathBlock",
  fields: [
    {
      name: "math",
      type: "text",
      required: true,
      label: "Math Expression",
      admin: {
        description: "Enter a LaTeX math expression.",
      },
    },
    {
      name: "description",
      type: "text",
      label: "Description",
      admin: {
        description:
          'Name this formula in plain words, e.g. "the Cauchy–Schwarz inequality". Read aloud by the AI voice-over in place of the LaTeX, and used as the formula\'s screen reader label.',
      },
    },
  ],
  graphQL: {
    singularName: "InlineMathBlock",
  },
  labels: {
    plural: "Inline Math Blocks",
    singular: "Inline Math Block",
  },
  admin: {
    images: blockImages("inlineMathBlock"),
    components: {
      Label: "/blocks/Math/AdminComponent",
    },
  },
}

export const DisplayMathBlock: Block = {
  slug: "displayMathBlock",
  jsx: displayMathJSX,
  interfaceName: "DisplayMathBlock",
  fields: [
    {
      name: "math",
      type: "textarea",
      required: true,
      label: "Math Expression",
      admin: {
        description: "Enter a LaTeX math expression.",
      },
    },
    {
      name: "description",
      type: "text",
      label: "Description",
      admin: {
        description:
          'Name this formula in plain words, e.g. "the Cauchy–Schwarz inequality". Read aloud by the AI voice-over in place of the LaTeX, and used as the formula\'s screen reader label.',
      },
    },
  ],
  graphQL: {
    singularName: "DisplayMathBlock",
  },
  labels: {
    plural: "Display Math Blocks",
    singular: "Display Math Block",
  },
  admin: {
    images: blockImages("displayMathBlock"),
    components: {
      Label: "/blocks/Math/AdminComponent",
    },
  },
}
