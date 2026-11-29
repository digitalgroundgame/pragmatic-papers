import { anyone, editor, writerOrEditor } from "@/access/collections"
import {
  MetaDescriptionField,
  MetaImageField,
  MetaTitleField,
  OverviewField,
  PreviewField,
} from "@payloadcms/plugin-seo/fields"
import type { CollectionConfig } from "payload"
import { slugField } from "payload"
import { revalidateNavLinks, revalidateNavLinksDelete } from "@/hooks/revalidateNavLinks"
import { asideField } from "@/blocks/Panel/aside"
import {
  rememberTopicArticles,
  revalidateTopicChange,
  revalidateTopicDelete,
} from "./hooks/revalidateTopic"

export const Topics: CollectionConfig = {
  slug: "topics",
  access: {
    create: writerOrEditor,
    delete: editor,
    read: anyone,
    update: editor,
  },
  admin: {
    group: "Content",
    defaultColumns: ["name", "slug", "updatedAt"],
    useAsTitle: "name",
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: "Content",
          fields: [
            {
              name: "name",
              type: "text",
              required: true,
              unique: true,
            },
            {
              name: "description",
              type: "textarea",
              admin: {
                description: "Optional description for this topic",
              },
            },
          ],
        },
        {
          label: "Aside",
          fields: [
            asideField({
              description:
                "Panels beside this topic's articles. Leave empty for the usual ones: most read in the topic, who writes on it, topics often paired with it, and the newsletter.",
            }),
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
              hasGenerateFn: true,
              titlePath: "meta.title",
              descriptionPath: "meta.description",
            }),
          ],
        },
      ],
    },
    slugField({ useAsSlug: "name" }),
  ],
  hooks: {
    // A nav link can point at a topic.
    afterChange: [revalidateTopicChange, revalidateNavLinks],
    beforeDelete: [rememberTopicArticles],
    afterDelete: [revalidateTopicDelete, revalidateNavLinksDelete],
  },
}
