import { admin } from "@/access/collections"
import { type Webhook } from "@/payload-types"
import { type FieldHookArgs, type CollectionConfig } from "payload"

const PUSHED_AT = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "medium" })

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
        afterRead: [
          (ctx: FieldHookArgs<Webhook>): string => {
            // `reduce` with no seed throws on an empty array, which a webhook that has never
            // pushed (or had its history cleared) stores, failing every read of it.
            const latest = ctx.data?.pushed
              ?.map((v) => {
                return { vol: v.volumeNumber, time: new Date(v.timePushed ?? 0) }
              })
              .reduce<{ vol?: number | null; time: Date } | undefined>(
                (prev, curr) => (prev && prev.time > curr.time ? prev : curr),
                undefined,
              )
            if (!latest) return "-"
            const vol = latest.vol != null ? `Vol. ${latest.vol}` : "Special edition"
            return `${vol} - ${PUSHED_AT.format(latest.time)}`
          },
        ],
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
