import {
  canCreateArticle,
  deleteByEditorAccess,
  isDraftOrEditor,
  readPublishedOrStaff,
} from "@/access/policies"
import { adminFieldLevel, editorFieldLevel, shownToEditors } from "@/access/fields"
import { AUTHOR_ROLES } from "@/access/roles"
import { Banner } from "@/blocks/Banner/config"
import { Code } from "@/blocks/Code/config"
import { FootnoteBlock } from "@/blocks/Footnote/config"
import { FootnoteShortcutFeature } from "@/blocks/Footnote/shortcutFeature"
import { InteractiveMap } from "@/blocks/InteractiveMap/config"
import { DisplayMathBlock, InlineMathBlock } from "@/blocks/Math/config"
import { MediaBlock } from "@/blocks/MediaBlock/config"
import { MediaCollageBlock } from "@/blocks/MediaCollageBlock/config"
import { SocialEmbed } from "@/blocks/SocialEmbed/config"
import { LegacyBlueskyEmbed } from "@/blocks/SocialEmbed/embeds/BlueskyEmbed/config"
import { LegacyRedditEmbed } from "@/blocks/SocialEmbed/embeds/RedditEmbed/config"
import { LegacyTikTokEmbed } from "@/blocks/SocialEmbed/embeds/TikTokEmbed/config"
import { LegacyTwitterEmbed } from "@/blocks/SocialEmbed/embeds/TwitterEmbed/config"
import { LegacyYouTubeEmbed } from "@/blocks/SocialEmbed/embeds/YouTubeEmbed/config"
import { SquiggleRule } from "@/blocks/SquiggleRule/config"
import { Timeline } from "@/blocks/Timeline/config"
import {
  canCloneFromProduction,
  cloneFromProductionEndpoint,
  productionSearchEndpoint,
} from "@/collections/Articles/endpoints/cloneFromProduction"
import { detectMathBlocks } from "@/collections/Articles/hooks/detectMathBlocks"
import { generateBlockImages } from "@/collections/Articles/hooks/generateBlockImages"
import { trimSubstackUrl, validateSubstackUrl } from "@/collections/Articles/substackUrl"
import { generateFootnotes } from "@/collections/Articles/hooks/generateFootnotes"
import { populateMetaImageFromHero } from "@/collections/Articles/hooks/populateMetaImageFromHero"
import { onlyEditorsChangeLiveArticles } from "@/collections/Articles/hooks/onlyEditorsChangeLiveArticles"
import { removeFromRankings } from "@/collections/Articles/hooks/removeFromRankings"
import { revalidateArticle, revalidateDelete } from "@/collections/Articles/hooks/revalidateArticle"
import { setContentUpdatedAt } from "@/collections/Articles/hooks/setContentUpdatedAt"
import { revalidateNavLinks, revalidateNavLinksDelete } from "@/hooks/revalidateNavLinks"
import { populateTableOfContentsAnchors, tableOfContentsField } from "@/components/TableOfContents"
import { TableOfContentsLabelsFeature } from "@/components/TableOfContents/feature"
import { footnotesArrayField } from "@/fields/footnotes"
import { generatePreviewPath } from "@/utilities/generatePreviewPath"
import { rememberReadersCopy } from "@/utilities/readersCopy"

import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"
import {
  AlignFeature,
  BlockquoteFeature,
  BlocksFeature,
  ChecklistFeature,
  EXPERIMENTAL_TableFeature,
  FixedToolbarFeature,
  HeadingFeature,
  HorizontalRuleFeature,
  IndentFeature,
  InlineToolbarFeature,
  lexicalEditor,
  OrderedListFeature,
  StrikethroughFeature,
  SubscriptFeature,
  SuperscriptFeature,
  UnorderedListFeature,
} from "@payloadcms/richtext-lexical"
import type { CollectionConfig } from "payload"
import { slugField } from "payload"
import { showStatsTab, statsFlagField } from "@/collections/Articles/stats/access"
import { articleStatsEndpoints } from "@/collections/Articles/stats/endpoint"
import { grantAuthorsPublicProfile } from "@/collections/Articles/hooks/grantAuthorsPublicProfile"
import {
  clearPublishNotices,
  notifyAuthorsOnPublish,
} from "@/collections/Articles/hooks/notifyAuthorsOnPublish"
import {
  closeSuggestionsOnTrash,
  deleteSuggestionsWithArticle,
} from "@/collections/Suggestions/hooks/articleHooks"
import { setCreatedBy } from "@/collections/Articles/hooks/setCreatedBy"
import { setPublishedAtDefault } from "@/collections/Articles/hooks/setPublishedAtDefault"

export const Articles: CollectionConfig = {
  slug: "articles",
  // Deleting moves a document to the trash, to restore or delete for good (`@/access/trash`).
  trash: true,
  access: {
    create: canCreateArticle,
    delete: deleteByEditorAccess,
    read: readPublishedOrStaff,
    update: isDraftOrEditor,
  },
  endpoints: [productionSearchEndpoint, cloneFromProductionEndpoint, ...articleStatsEndpoints],
  admin: {
    group: "Content",
    components: {
      // Payload shows the ⋯ menu whenever this is set, so leave it unset where cloning is off.
      listMenuItems: canCloneFromProduction()
        ? ["@/collections/Articles/components/CloneFromProduction#CloneFromProduction"]
        : undefined,
    },
    defaultColumns: ["title", "slug", "updatedAt"],
    livePreview: {
      url: ({ data, req }) =>
        generatePreviewPath({
          slug: data?.slug,
          collection: "articles",
          req,
        }),
    },
    preview: (data, { req }) =>
      generatePreviewPath({
        slug: data?.slug as string,
        collection: "articles",
        req,
      }),
    useAsTitle: "title",
  },
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
    },
    // START TABS FIELDS
    {
      type: "tabs",
      tabs: [
        {
          fields: [
            {
              name: "content",
              type: "richText",
              editor: lexicalEditor({
                features: ({ rootFeatures }) => {
                  return [
                    ...rootFeatures,
                    AlignFeature(),
                    HeadingFeature({ enabledHeadingSizes: ["h2", "h3", "h4"] }),
                    BlocksFeature({
                      blocks: [
                        Banner,
                        Code,
                        InteractiveMap,
                        MediaBlock,
                        MediaCollageBlock,
                        DisplayMathBlock,
                        SquiggleRule,
                        SocialEmbed,
                        Timeline,
                        // Legacy blocks for backward compatibility with existing content
                        LegacyBlueskyEmbed,
                        LegacyRedditEmbed,
                        LegacyTikTokEmbed,
                        LegacyTwitterEmbed,
                        LegacyYouTubeEmbed,
                      ],
                      inlineBlocks: [InlineMathBlock, FootnoteBlock],
                    }),
                    FootnoteShortcutFeature(),
                    TableOfContentsLabelsFeature(),
                    FixedToolbarFeature(),
                    InlineToolbarFeature(),
                    HorizontalRuleFeature(),
                    BlockquoteFeature(),
                    EXPERIMENTAL_TableFeature(),
                    StrikethroughFeature(),
                    SubscriptFeature(),
                    SuperscriptFeature(),
                    IndentFeature(),
                    UnorderedListFeature(),
                    OrderedListFeature(),
                    ChecklistFeature(),
                  ]
                },
              }),
              hooks: {
                beforeChange: [populateTableOfContentsAnchors],
              },
              label: false,
              required: true,
            },
            footnotesArrayField(),
          ],
          label: "Content",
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
            MetaTitleField({
              hasGenerateFn: true,
            }),
            MetaImageField({
              relationTo: "media",
            }),

            MetaDescriptionField({
              hasGenerateFn: true,
            }),
            PreviewField({
              // if the `generateUrl` function is configured
              hasGenerateFn: true,

              // field paths to match the target field for data
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
        {
          label: "Narration",
          fields: [
            {
              name: "narration",
              type: "upload",
              label: "Audio File",
              filterOptions: {
                mimeType: {
                  contains: "audio",
                },
              },
              relationTo: "media",
            },
            {
              name: "extractNarration",
              type: "ui",
              admin: {
                components: {
                  Field:
                    "@/collections/Articles/components/ExtractNarrationButton#ExtractNarrationButton",
                },
              },
            },
          ],
        },
        {
          label: "Stats",
          description:
            "How many people read this article, by our own count and Google Analytics', with its narration plays, comments, likes and ranking. Writers see the stats of articles they're credited on, narrators of articles they narrated.",
          admin: { condition: showStatsTab },
          fields: [
            {
              name: "stats",
              type: "ui",
              admin: {
                components: {
                  Field: "@/collections/Articles/components/ArticleStats#ArticleStats",
                },
              },
            },
          ],
        },
      ],
    },
    // END TABS FIELDS
    statsFlagField,
    {
      name: "suggestions",
      type: "ui",
      admin: {
        position: "sidebar",
        components: {
          Field: "@/collections/Suggestions/components/SuggestionsField#SuggestionsField",
        },
      },
    },
    {
      name: "heroImage",
      type: "upload",
      relationTo: "media",
      admin: {
        position: "sidebar",
      },
    },
    slugField(),
    {
      name: "enableMathRendering",
      type: "checkbox",
      defaultValue: false,
      admin: {
        hidden: true,
      },
    },
    {
      name: "publishedAt",
      type: "date",
      // A copy is dated when it's published.
      disableDuplicate: true,
      access: {
        update: editorFieldLevel,
      },
      admin: {
        date: {
          pickerAppearance: "dayAndTime",
        },
        position: "sidebar",
      },
      hooks: {
        beforeChange: [setPublishedAtDefault],
      },
    },
    // After the content and publishedAt, so it compares what their own hooks produced.
    {
      name: "contentUpdatedAt",
      type: "date",
      label: "Content updated",
      access: {
        create: adminFieldLevel,
        update: adminFieldLevel,
      },
      admin: {
        position: "sidebar",
        date: {
          pickerAppearance: "dayAndTime",
        },
        description:
          'When readers last saw a change to the title, text, hero image, authors or narration. The article shows it as "Updated". Admins can correct it, or clear it to go back to the publish date.',
      },
      hooks: {
        beforeChange: [setContentUpdatedAt],
      },
    },
    {
      name: "authors",
      type: "relationship",
      admin: {
        position: "sidebar",
      },
      hasMany: true,
      relationTo: "users",
      // Someone already credited stays valid after losing their role, or no article of theirs
      // could be saved again.
      filterOptions: {
        or: [{ roles: { in: AUTHOR_ROLES } }, { publicProfile: { equals: true } }],
      },
    },
    {
      name: "topics",
      type: "relationship",
      admin: {
        position: "sidebar",
      },
      hasMany: true,
      relationTo: "topics",
    },
    tableOfContentsField(),
    {
      name: "syndicateToSubstack",
      type: "checkbox",
      // A copy has no post on Substack, and an editor chooses whether it gets one.
      disableDuplicate: true,
      label: "Syndicate to Substack",
      defaultValue: false,
      access: {
        create: editorFieldLevel,
        update: editorFieldLevel,
      },
      admin: {
        position: "sidebar",
        condition: shownToEditors,
        description:
          "Adds the published article to the Substack import feed. Takes effect once the article is published.",
      },
    },
    {
      name: "substackUrl",
      type: "text",
      disableDuplicate: true,
      label: "Substack post URL",
      access: {
        create: editorFieldLevel,
        update: editorFieldLevel,
      },
      admin: {
        position: "sidebar",
        condition: (data, siblingData, context) =>
          Boolean(data?.syndicateToSubstack) && shownToEditors(data, siblingData, context),
        description:
          "Once Substack has imported the article, paste the post's address here. It marks the article as imported, takes it out of the bulk import feed, and adds a Read on Substack link to the article.",
        placeholder: "https://thepragmaticpapers.substack.com/p/…",
      },
      hooks: {
        beforeValidate: [trimSubstackUrl],
      },
      validate: validateSubstackUrl,
    },
    {
      name: "substackImportUrl",
      type: "ui",
      admin: {
        position: "sidebar",
        condition: (data, siblingData, context) =>
          Boolean(data?.syndicateToSubstack) && shownToEditors(data, siblingData, context),
        components: {
          Field: "@/collections/Articles/components/SubstackImportUrl#SubstackImportUrl",
        },
      },
    },
    {
      name: "createdBy",
      type: "relationship",
      relationTo: "users",
      access: {
        update: () => false,
      },
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
  ],
  hooks: {
    beforeOperation: [onlyEditorsChangeLiveArticles],
    beforeChange: [
      rememberReadersCopy,
      setCreatedBy,
      generateFootnotes,
      detectMathBlocks,
      populateMetaImageFromHero,
    ],
    // The feed pictures are drawn first, so the Substack feeds revalidated after them name them.
    afterChange: [
      generateBlockImages,
      revalidateArticle,
      revalidateNavLinks,
      grantAuthorsPublicProfile,
      notifyAuthorsOnPublish,
      closeSuggestionsOnTrash,
    ],
    beforeDelete: [removeFromRankings, deleteSuggestionsWithArticle],
    afterDelete: [revalidateDelete, revalidateNavLinksDelete, clearPublishNotices],
  },
  versions: {
    drafts: {
      autosave: true,
      schedulePublish: true,
    },
    maxPerDoc: 50,
  },
}
