import type { GlobalConfig } from "payload"

import { adminFieldLevel } from "@/access/fields"
import { Content } from "@/blocks/Content/config"
import { withRowLabel } from "@/blocks/rowLabels/withRowLabel"
import { link } from "@/fields/link"
import { menu } from "@/fields/menu"
import { revalidateFooter } from "./hooks/revalidateFooter"

export const Footer: GlobalConfig = {
  slug: "footer",
  admin: {
    group: "Site",
  },
  access: {
    read: () => true,
    update: adminFieldLevel,
  },
  fields: [
    {
      name: "layout",
      type: "blocks",
      blocks: [withRowLabel(Content)],
      admin: {
        initCollapsed: true,
      },
    },
    menu({
      name: "navItems",
      label: "Navigation Items",
      maxRows: 6,
      labels: { singular: "Menu Item", plural: "Menu Items" },
    }),
    menu({
      name: "socials",
      label: "Social Links",
      maxRows: 10,
      labels: { singular: "Social Link", plural: "Social Links" },
    }),
    link({
      label: "Copyright",
      name: "copyright",
      admin: {
        description:
          "The copyright symbol (©) and current year are automatically prepended to the label.",
      },
    }),
  ],
  hooks: {
    afterChange: [revalidateFooter],
  },
}
