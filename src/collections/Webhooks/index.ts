import { admin } from "@/access/collections"
import { type Webhook } from "@/payload-types"
import { type FieldHookArgs, type CollectionConfig } from "payload"

import { mostRecentPush } from "./mostRecentPush"

export const Webhooks: CollectionConfig = {
  slug: "webhooks",
  admin: {
    group: "System",
  },
  access: {
    create: admin,
    delete: admin,
    read: admin,
    update: admin,
  },
  fields: [
    {
      name: "name",
      type: "text",
      required: false,
    },
    {
      name: "url",
      type: "text",
      required: true,
    },
    {
      type: "text",
      name: "mostRecent",
      label: "Most Recent",
      hooks: {
        afterRead: [(ctx: FieldHookArgs<Webhook>): string => mostRecentPush(ctx.data?.pushed)],
      },
      admin: {
        readOnly: true,
        description: "The most recent volume number that has been pushed to this webhook",
      },
    },
    {
      name: "pushed",
      type: "array",
      labels: {
        plural: "volumes",
        singular: "volume",
      },
      fields: [
        {
          name: "volumeNumber",
          type: "number",
          admin: {
            readOnly: true,
            hidden: true,
          },
        },
        {
          name: "timePushed",
          type: "date",
          admin: {
            readOnly: true,
            hidden: true,
          },
        },
      ],
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
  ],
}
