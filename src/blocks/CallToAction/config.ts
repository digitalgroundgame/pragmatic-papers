import type { Block } from "payload"

import {
  FixedToolbarFeature,
  HeadingFeature,
  IndentFeature,
  InlineToolbarFeature,
  lexicalEditor,
  OrderedListFeature,
  UnorderedListFeature,
} from "@payloadcms/richtext-lexical"

import { blockImages } from "@/blocks/blockImages"
import { menu } from "@/fields/menu"

export const CallToAction: Block = {
  slug: "cta",
  admin: {
    images: blockImages("cta"),
    components: {
      Label: { path: "@/blocks/rowLabels#BlockRowLabel", clientProps: { name: "Call to Action" } },
    },
  },
  interfaceName: "CallToActionBlock",
  fields: [
    {
      name: "richText",
      type: "richText",
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [
            ...rootFeatures,
            HeadingFeature({ enabledHeadingSizes: ["h1", "h2", "h3", "h4"] }),
            FixedToolbarFeature(),
            InlineToolbarFeature(),
            IndentFeature(),
            UnorderedListFeature(),
            OrderedListFeature(),
          ]
        },
      }),
      label: false,
    },
    menu({ name: "links", label: "Links", maxRows: 2 }),
  ],
  labels: {
    plural: "Calls to Action",
    singular: "Call to Action",
  },
}
