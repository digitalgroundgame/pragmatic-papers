import type { Block, Field } from "payload"

import {
  AlignFeature,
  BlocksFeature,
  EXPERIMENTAL_TableFeature,
  FixedToolbarFeature,
  HeadingFeature,
  IndentFeature,
  InlineToolbarFeature,
  lexicalEditor,
  UnorderedListFeature,
  OrderedListFeature,
} from "@payloadcms/richtext-lexical"

import { blockImages } from "@/blocks/blockImages"
import { CallToAction } from "@/blocks/CallToAction/config"
import { Merch } from "@/blocks/Merch/config"
import { NewsletterSignup } from "@/blocks/NewsletterSignup/config"

const columnFields: Field[] = [
  {
    name: "size",
    type: "select",
    defaultValue: "oneThird",
    options: [
      {
        label: "One Third",
        value: "oneThird",
      },
      {
        label: "Half",
        value: "half",
      },
      {
        label: "Two Thirds",
        value: "twoThirds",
      },
      {
        label: "Full",
        value: "full",
      },
    ],
  },
  {
    name: "richText",
    type: "richText",
    editor: lexicalEditor({
      features: ({ rootFeatures }) => {
        return [
          ...rootFeatures,
          HeadingFeature({ enabledHeadingSizes: ["h2", "h3", "h4"] }),
          FixedToolbarFeature(),
          InlineToolbarFeature(),
          IndentFeature(),
          UnorderedListFeature(),
          OrderedListFeature(),
          AlignFeature(),
          EXPERIMENTAL_TableFeature(),
          BlocksFeature({ blocks: [CallToAction, NewsletterSignup, Merch] }),
        ]
      },
    }),
    label: false,
  },
]

export const Content: Block = {
  slug: "content",
  admin: {
    images: blockImages("content"),
    components: {
      Label: { path: "@/blocks/rowLabels#BlockRowLabel", clientProps: { name: "Content" } },
    },
  },
  interfaceName: "ContentBlock",
  fields: [
    {
      name: "width",
      type: "select",
      defaultValue: "narrow",
      options: [
        { label: "Narrow", value: "narrow" },
        { label: "Wide", value: "wide" },
        { label: "Full", value: "full" },
      ],
    },
    {
      name: "columns",
      type: "array",
      admin: {
        initCollapsed: true,
        components: { RowLabel: "@/blocks/rowLabels#ColumnRowLabel" },
      },
      fields: columnFields,
    },
  ],
}
