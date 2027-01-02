import type { CollectionConfig, Condition } from "payload"

import { editor } from "@/access/collections"
import { link } from "@/fields/link"
import { rememberReadersCopy } from "@/utilities/readersCopy"

import { revalidateCampaigns, revalidateCampaignsDelete } from "./hooks/revalidateCampaigns"
import {
  ALL_SECTIONS,
  CAMPAIGN_AUDIENCES,
  CAMPAIGN_SECTIONS,
  CAMPAIGN_SHOWS,
  DEFAULT_COOLDOWN_DAYS,
  DEFAULT_DELAY_SECONDS,
} from "./options"

const hasMessage: Condition = (data) => data?.shows === "message" || data?.shows === "card"

/** A message's button is the one thing it asks of a reader, so it can't be blank. */
export const validateButtonLabel = (value: string | null | undefined): true | string =>
  value?.trim() ? true : "Say what the button does, like “Design your card”."

export const Campaigns: CollectionConfig = {
  slug: "campaigns",
  access: {
    create: editor,
    delete: editor,
    // The site reads them itself (`getCampaigns`): names and drafts are for editors only.
    read: editor,
    update: editor,
  },
  // The list's order is who goes first when a reader could see two.
  orderable: true,
  admin: {
    group: "Site",
    useAsTitle: "name",
    defaultColumns: ["name", "shows", "audience", "_status"],
    description:
      "Popups, and blocks on pages, that ask readers for one thing. Published ones are running; to start or stop one later, schedule it from the Publish menu. A reader who could see two gets the higher in this list, and no other popup for a day. They show while Campaigns is on in Settings.",
  },
  fields: [
    {
      name: "name",
      type: "text",
      required: true,
      admin: { description: "Only editors see this." },
    },
    {
      name: "shows",
      type: "select",
      required: true,
      defaultValue: "newsletter",
      options: [...CAMPAIGN_SHOWS],
      admin: {
        description:
          "The card comes together when the reader first sees it, with their name on a sample design. Only signed-in readers who haven't designed theirs see it, while Reader cards is on in Settings.",
      },
    },
    {
      name: "message",
      type: "group",
      admin: { condition: hasMessage },
      fields: [
        { name: "heading", type: "text", required: true, maxLength: 80 },
        { name: "text", type: "textarea", maxLength: 280 },
        link({
          name: "button",
          label: "Button",
          component: {
            label: { validate: validateButtonLabel },
            variant: { defaultValue: "branded", admin: { hidden: true } },
          },
        }),
      ],
    },
    {
      name: "audience",
      label: "Who sees it",
      type: "select",
      required: true,
      defaultValue: "signedOut",
      options: [...CAMPAIGN_AUDIENCES],
      admin: {
        // Only signed-in readers have a card.
        condition: (data) => data?.shows !== "card",
        description: "Staff who are logged in count as signed in.",
      },
    },
    {
      name: "popup",
      type: "group",
      fields: [
        {
          name: "sections",
          label: "Where it opens",
          type: "select",
          hasMany: true,
          defaultValue: ALL_SECTIONS,
          options: [...CAMPAIGN_SECTIONS],
          admin: {
            description:
              "Leave it empty to show this only in Campaign blocks, which go in a page's layout. Visitors from a search engine never see a popup on their first page, because Google ranks pages lower for it.",
          },
        },
        {
          type: "row",
          fields: [
            {
              name: "delay",
              label: "Seconds before it opens",
              type: "number",
              required: true,
              min: 1,
              max: 120,
              defaultValue: DEFAULT_DELAY_SECONDS,
              admin: {
                width: "50%",
                description: "Or a full screen of scrolling, if that comes first.",
              },
            },
            {
              name: "cooldown",
              label: "Days before it asks again",
              type: "number",
              required: true,
              min: 1,
              max: 365,
              defaultValue: DEFAULT_COOLDOWN_DAYS,
              admin: {
                width: "50%",
                description:
                  "After a reader closes it. Once they do what it asks, it never comes back.",
              },
            },
          ],
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [rememberReadersCopy],
    afterChange: [revalidateCampaigns],
    afterDelete: [revalidateCampaignsDelete],
  },
  versions: {
    drafts: { autosave: true, schedulePublish: true },
    maxPerDoc: 50,
  },
}
