import type { CollectionConfig } from "payload"

import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"

import { editor } from "@/access/collections"
import { isPublishedOrStaff } from "@/access/policies"
import { link } from "@/fields/link"
import { rowLabel } from "@/fields/rowLabel"
import { slugField } from "payload"
import { populatePublishedAt } from "@/hooks/populatePublishedAt"
import { profileOptions } from "@/interactives/profiles"
import { WHIP_COUNT_PROFILE_ID } from "@/interactives/whip-count/profile"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"

import { revalidateInteractive, revalidateInteractiveDelete } from "./hooks/revalidateInteractive"
import { rememberReadersCopy } from "@/utilities/readersCopy"

/** Shows a field only on a whip count, or only on a drilldown fed by a sync. */
const isWhipCount = (data: { profile?: unknown } | undefined): boolean =>
  data?.profile === WHIP_COUNT_PROFILE_ID

/**
 * Interactives — long-lived interactive pages, one per document, at /interactives/<slug>.
 *
 * This is the editorial half of an interactive: the title, standfirst and sources, which
 * code-owned profile draws it, and how its data feed is read. The data itself lives in
 * `interactive-snapshots`, written by the sync job; the layout, colours and geometry live in
 * code under `src/interactives/<profile>`. An editor here never touches data and a researcher
 * never touches layout — see `src/interactives/types.ts` for the rule.
 *
 * A whip count (profile `whip-count`) is the exception: its snapshot holds one count that
 * pushes keep current and editors change row by row in the snapshot, so it has no feed to
 * read and adds a methodology note.
 */
export const Interactives: CollectionConfig<"interactives"> = {
  slug: "interactives",
  labels: {
    singular: "Interactive",
    plural: "Interactives",
  },
  access: {
    create: editor,
    delete: editor,
    read: isPublishedOrStaff,
    update: editor,
  },
  defaultPopulate: {
    title: true,
    slug: true,
  },
  admin: {
    defaultColumns: ["title", "slug", "profile", "updatedAt"],
    description:
      "Interactive pages drawn by a code-owned profile from a researcher's data feed. Editors own the words, the sources and when a data snapshot goes live; the feed owns the numbers.",
    group: "Interactives",
    livePreview: {
      url: ({ data, req }) =>
        generatePreviewPath({ slug: data?.slug, collection: "interactives", req }),
    },
    preview: (data, { req }) =>
      generatePreviewPath({ slug: data?.slug as string, collection: "interactives", req }),
    useAsTitle: "title",
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      type: "tabs",
      tabs: [
        {
          label: "Content",
          fields: [
            {
              name: "profile",
              type: "select",
              required: true,
              options: profileOptions(),
              admin: {
                description:
                  "Which code-owned profile draws this interactive: a map with its geometry, presentation and feed adapter, or a whip count. Adding one is a code change under src/interactives.",
              },
            },
            {
              name: "intro",
              type: "richText",
              admin: {
                description: "Standfirst shown above the interactive.",
              },
            },
            {
              name: "sources",
              type: "array",
              label: "Sources / Attribution",
              labels: { singular: "Source", plural: "Sources" },
              admin: {
                description: "Shown as a small attribution footer beneath the interactive.",
                components: {
                  RowLabel: rowLabel("Source", [
                    { path: ["link.label", "link.reference", "link.url"] },
                  ]),
                },
              },
              fields: [
                link({
                  label: "Source",
                  component: {
                    type: { defaultValue: "custom" },
                    label: { label: "Name" },
                    variant: { admin: { hidden: true } },
                  },
                }),
              ],
            },
            {
              name: "methodology",
              type: "textarea",
              admin: {
                condition: (data) => isWhipCount(data),
                description:
                  "How positions are assigned and what is unconfirmed. Shown under the count.",
              },
            },
          ],
        },
        {
          label: "Data feed",
          fields: [
            {
              name: "feed",
              type: "group",
              admin: {
                description:
                  "How this interactive's data arrives. A map's sync job runs daily and can be run now from Snapshots; a whip count takes pushes (POST /next/whip-counts/<slug>). Each new version is a draft snapshot for review; auto-publish skips the review.",
              },
              fields: [
                {
                  name: "enabled",
                  type: "checkbox",
                  defaultValue: true,
                  admin: {
                    condition: (data) => !isWhipCount(data),
                    description: "Uncheck to freeze the data at its current snapshot.",
                  },
                },
                {
                  name: "ref",
                  type: "text",
                  required: true,
                  defaultValue: "release",
                  admin: {
                    condition: (data) => !isWhipCount(data),
                    description:
                      'Which revision of the researcher\'s repository to read. Leave as "release" to follow their newest published data release, which is an immutable snapshot and the way they ask to be read. A branch, tag or commit is honoured verbatim, for pinning or debugging.',
                  },
                },
                {
                  name: "autoPublish",
                  type: "checkbox",
                  defaultValue: false,
                  label: "Auto-publish new snapshots",
                  admin: {
                    description:
                      "Publish each new snapshot as soon as it validates, without an editor's review. For a whip count, a push is still saved as a draft while its snapshot has unpublished edits, which publishing would carry live.",
                  },
                },
              ],
            },
          ],
        },
        {
          name: "meta",
          label: "SEO",
          fields: [
            OverviewField({
              titlePath: "meta.title",
              descriptionPath: "meta.description",
              imagePath: "meta.image",
            }),
            MetaTitleField({ hasGenerateFn: true }),
            MetaImageField({ relationTo: "media" }),
            MetaDescriptionField({}),
            PreviewField({
              hasGenerateFn: true,
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
      ],
    },
    {
      name: "publishedAt",
      type: "date",
      admin: { position: "sidebar" },
    },
    slugField(),
  ],
  hooks: {
    afterChange: [revalidateInteractive],
    beforeChange: [rememberReadersCopy, populatePublishedAt],
    afterDelete: [revalidateInteractiveDelete],
  },
  versions: {
    drafts: {
      autosave: true,
      schedulePublish: true,
    },
    maxPerDoc: 50,
  },
}
