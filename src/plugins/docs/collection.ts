import { rememberReadersCopy } from "@/utilities/readersCopy"
import { editor } from "@/access/collections"
import { isPublishedOrStaff } from "@/access/policies"
import { type Role, STAFF_ROLES } from "@/access/roles"
import { Banner } from "@/blocks/Banner/config"
import { Code } from "@/blocks/Code/config"
import { FootnoteBlock } from "@/blocks/Footnote/config"
import { DisplayMathBlock, InlineMathBlock } from "@/blocks/Math/config"
import { MediaBlock } from "@/blocks/MediaBlock/config"
import { MediaCollageBlock } from "@/blocks/MediaCollageBlock/config"
import { Timeline } from "@/blocks/Timeline/config"
import { populateTableOfContentsAnchors, tableOfContentsField } from "@/components/TableOfContents"
import { TableOfContentsLabelsFeature } from "@/components/TableOfContents/feature"
import { slugField } from "payload"
import { TOURS } from "@/plugins/tours"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"
import { createParentField } from "@payloadcms/plugin-nested-docs"
import {
  BlocksFeature,
  FixedToolbarFeature,
  HeadingFeature,
  HorizontalRuleFeature,
  InlineCodeFeature,
  InlineToolbarFeature,
  lexicalEditor,
  OrderedListFeature,
  UnorderedListFeature,
} from "@payloadcms/richtext-lexical"
import type { Block, CollectionConfig } from "payload"

import {
  creditCreator,
  dismissRepoChangesEndpoint,
  editorUnlessPublishedSync,
  editorUnlessSynced,
  repoChangesEndpoint,
  repoFieldsLocked,
  takeOverEndpoint,
} from "./ownership"
import { revalidateDoc, revalidateDocDelete } from "./revalidateDoc"

/** The blocks a doc can hold. Those with a `jsx` converter can be written in its Markdown. */
export const DOCS_BLOCKS: Block[] = [
  Banner,
  Code,
  DisplayMathBlock,
  MediaBlock,
  MediaCollageBlock,
  Timeline,
]
export const DOCS_INLINE_BLOCKS: Block[] = [InlineMathBlock, FootnoteBlock]

export const DOCS_SLUG = "docs"

const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  "chief-editor": "Chief Editor",
  editor: "Editor",
  writer: "Writer",
  narrator: "Narrator",
  member: "Member",
}

/**
 * Help articles at /docs, about how the site works. They nest (the nested docs plugin adds each
 * one's `parent` and `breadcrumbs`): an area like Writing has no parent, its sections sit under
 * it, and their docs under them, so a doc is read at `/docs/<area>/<section>/<slug>`. Editors
 * drag docs into order among their siblings, and move one by picking its parent. The docs in
 * src/docs/, written by Claude, which each deploy syncs here credited to Claude's account
 * (`syncRepoDocs`); an editor can take one over, and from then on it's theirs.
 */
export const Docs: CollectionConfig<"docs"> = {
  slug: DOCS_SLUG,
  labels: { singular: "Doc", plural: "Docs" },
  // Dragged into order in the list: siblings sit in that order in the sidebar.
  orderable: true,
  access: {
    create: editor,
    delete: editorUnlessPublishedSync,
    read: isPublishedOrStaff,
    // Synced docs follow the repo, so they're read-only until an editor takes one over.
    update: editorUnlessSynced,
  },
  defaultPopulate: {
    title: true,
    slug: true,
  },
  admin: {
    group: "Help",
    useAsTitle: "title",
    defaultColumns: ["title", "navTitle", "parent", "author", "updatedAt", "_status"],
    livePreview: {
      url: ({ data, req }) => generatePreviewPath({ slug: data?.slug, collection: DOCS_SLUG, req }),
    },
    preview: (data, { req }) =>
      generatePreviewPath({ slug: data?.slug as string, collection: DOCS_SLUG, req }),
  },
  endpoints: [takeOverEndpoint, repoChangesEndpoint, dismissRepoChangesEndpoint],
  fields: [
    {
      // Above the rest, so an editor opening a synced doc sees why it's read-only.
      name: "syncNote",
      type: "ui",
      admin: {
        position: "sidebar",
        condition: (data) => Boolean(data?.syncedFromRepo),
        components: { Field: "@/plugins/docs/components/TakeOver#TakeOver" },
      },
    },
    {
      // On a doc a person writes, once the repo has changed its copy since they took it over.
      name: "repoChanges",
      type: "ui",
      admin: {
        position: "sidebar",
        condition: (data) => Boolean(data?.id) && !data?.syncedFromRepo,
        components: { Field: "@/plugins/docs/components/RepoChanges#RepoChanges" },
      },
    },
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      name: "navTitle",
      label: "Sidebar title",
      type: "text",
      admin: {
        description:
          'A short name for the docs sidebar, like "Footnotes". Left empty, the sidebar shows the title.',
      },
    },
    {
      name: "summary",
      type: "textarea",
      required: true,
      maxLength: 200,
      admin: {
        description: "One or two sentences. The help bell shows it under the title.",
      },
    },
    {
      name: "content",
      type: "richText",
      required: true,
      hooks: {
        beforeChange: [populateTableOfContentsAnchors],
      },
      editor: lexicalEditor({
        features: ({ rootFeatures }) => [
          ...rootFeatures,
          HeadingFeature({ enabledHeadingSizes: ["h2", "h3"] }),
          // A doc shows the blocks it describes, so the article's text blocks are here too.
          BlocksFeature({
            blocks: DOCS_BLOCKS,
            inlineBlocks: DOCS_INLINE_BLOCKS,
          }),
          FixedToolbarFeature(),
          InlineToolbarFeature(),
          HorizontalRuleFeature(),
          // Docs name things to type, like /banner, in code.
          InlineCodeFeature(),
          UnorderedListFeature(),
          OrderedListFeature(),
          TableOfContentsLabelsFeature(),
        ],
      }),
    },
    // The sidebar shows these in this order.
    {
      name: "heroImage",
      type: "upload",
      relationTo: "media",
      admin: {
        position: "sidebar",
        description:
          "Shown above the doc's title, beside it in the help bell, and in link previews. Optional.",
      },
    },
    {
      name: "publishedAt",
      type: "date",
      required: true,
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayOnly", displayFormat: "MMMM d, yyyy" },
        description: "The day the feature reaches the live site. Newest docs list first.",
      },
    },
    {
      name: "revisedAt",
      label: "Updated",
      type: "date",
      admin: {
        position: "sidebar",
        date: { pickerAppearance: "dayOnly", displayFormat: "MMMM d, yyyy" },
        description:
          "The day the doc last changed in a way readers should know about, shown beside its date. The bell still lists it under the published date.",
      },
    },
    slugField(),
    // The nested docs plugin adds `parent` at the end; declaring it here puts it under the slug
    // in the sidebar. The plugin finds it by name and adds its own filter.
    createParentField(DOCS_SLUG),
    {
      name: "audience",
      type: "select",
      hasMany: true,
      options: STAFF_ROLES.map((role) => ({ label: ROLE_LABELS[role], value: role })),
      admin: {
        position: "sidebar",
        description: "Who the help bell tells. Empty means all staff; admins see every doc.",
      },
    },
    // On by default: a doc is reference reading, skimmed for the one section a reader needs.
    tableOfContentsField({ defaultValue: true }),
    {
      name: "tour",
      type: "text",
      admin: {
        position: "sidebar",
        description: `A guided tour of the feature, offered as Show me in the help bell and on the doc. One of: ${Object.keys(TOURS).join(", ")}.`,
      },
      validate: (value: string | null | undefined) =>
        !value || Object.hasOwn(TOURS, value) || `No tour is called "${value}".`,
    },
    {
      // Who the doc is credited to: the docs account for the docs deploys sync from src/docs/,
      // otherwise the editor who wrote it or took it over.
      name: "author",
      access: { update: repoFieldsLocked },
      type: "relationship",
      relationTo: "users",
      admin: { position: "sidebar", readOnly: true },
    },
    {
      // Whether deploys keep the doc in step with src/docs/. Set by the sync, cleared by Take
      // over. Kept beside `author` so access and readers' pages needn't read users.
      name: "syncedFromRepo",
      access: { update: repoFieldsLocked },
      type: "checkbox",
      defaultValue: false,
      index: true,
      admin: { hidden: true },
    },
    {
      // A synced doc's writer when it isn't Claude, from its file's `writtenBy`.
      name: "writtenBy",
      access: { update: repoFieldsLocked },
      type: "text",
      admin: { hidden: true },
    },
    {
      // The hash of the files in src/docs/ the doc was last synced from.
      name: "sourceHash",
      access: { update: repoFieldsLocked },
      type: "text",
      admin: { hidden: true },
    },
  ],
  hooks: {
    beforeChange: [rememberReadersCopy, creditCreator],
    afterChange: [revalidateDoc],
    afterDelete: [revalidateDocDelete],
  },
  versions: {
    drafts: {
      autosave: true,
    },
    maxPerDoc: 50,
  },
}
