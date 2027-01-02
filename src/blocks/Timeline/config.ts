import type { Block } from "payload"

import { blockImages } from "@/blocks/blockImages"
import { link } from "@/fields/link"
import { rowLabel } from "@/fields/rowLabel"
import { timelineJSX } from "./markdown"

export const Timeline: Block = {
  slug: "timeline",
  jsx: timelineJSX,
  admin: { images: blockImages("timeline") },
  dbName: "timeline",
  interfaceName: "TimelineBlock",
  labels: { plural: "Timelines", singular: "Timeline" },
  fields: [
    { name: "title", type: "text" },
    {
      name: "events",
      type: "array",
      interfaceName: "TimelineEvents",
      required: true,
      minRows: 1,
      admin: {
        components: {
          RowLabel: rowLabel("Event", [
            { path: "date", as: "date" },
            { path: ["title", "description"] },
          ]),
        },
      },
      fields: [
        { name: "date", type: "date", required: true },
        { name: "title", type: "text" },
        { name: "description", type: "textarea" },
        { name: "avatar", type: "upload", relationTo: "media" },
        { name: "enableCitation", type: "checkbox", label: "Enable citation" },
        link({
          name: "citation",
          label: "Citation",
          admin: {
            condition: (_, siblingData) => Boolean(siblingData?.enableCitation),
          },
        }),
      ],
    },
  ],
}
